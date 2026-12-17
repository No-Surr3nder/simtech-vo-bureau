-- La banque dans la compta : les mouvements Qonto sont gardés (date, montant, libellé, référence ; ni IBAN ni notes),
-- relevés chaque soir et à la demande par le serveur, et rapprochés des écritures de banque (512). Le rapprochement
-- se fait tout seul quand il n'y a pas de doute (le numéro de la pièce dans le libellé, ou un seul montant égal à
-- 15 jours près) ; sinon le trésorier ou un administrateur relie, sépare, ou passe l'écriture d'un mouvement qui
-- n'a pas de pièce (don, cotisation, subvention, frais bancaires…).

create table public.mouvements_banque (
  id text primary key check (char_length(id) between 1 and 100),
  compte text not null check (char_length(compte) between 1 and 100),
  le date not null,
  montant numeric(12, 2) not null check (montant <> 0),
  libelle text not null check (char_length(libelle) between 1 and 200),
  reference text check (reference is null or char_length(reference) <= 140),
  releve_le timestamptz not null default now(),
  -- La ligne de banque (512) de la compta qui lui correspond.
  ligne uuid unique references public.lignes_ecriture (id),
  auto boolean not null default false,
  rapproche_le timestamptz,
  rapproche_par uuid references public.membres (id),
  -- Les écritures qu'une personne a séparées de ce mouvement : le rapprochement automatique ne les reprend pas.
  ecartees uuid[] not null default '{}'
);
comment on table public.mouvements_banque is 'Les mouvements réglés du compte Qonto, relevés par le serveur, rapprochés des écritures de banque. Bureau seul.';
create index mouvements_banque_le_idx on public.mouvements_banque (le desc);
create index mouvements_banque_rapproche_par_idx on public.mouvements_banque (rapproche_par);
alter table public.mouvements_banque enable row level security;
revoke all on public.mouvements_banque from anon, authenticated;
grant select on public.mouvements_banque to authenticated;
create policy "Le bureau voit les mouvements de la banque" on public.mouvements_banque for select to authenticated using ((select public.est_du_bureau()));
-- Le relevé (des dizaines de lignes chaque soir) et le rapprochement automatique ne sont pas notés au journal :
-- seuls les gestes d'une personne (relier, séparer, passer une écriture) le sont.
create trigger mouvements_banque_journal after update on public.mouvements_banque
  for each row when (new.auto is false and new.ligne is distinct from old.ligne) execute function public.journaliser();

-- L'état du relevé (une ligne) : quand, combien, et ce qui ne va pas. Plomberie, sans journal.
create table public.releve_banque (
  id smallint primary key default 1 check (id = 1),
  releve_le timestamptz,
  ajoutes integer not null default 0,
  erreur text check (erreur is null or char_length(erreur) <= 300),
  maj_le timestamptz not null default now()
);
alter table public.releve_banque enable row level security;
revoke all on public.releve_banque from anon, authenticated;

create function public.dernier_releve_banque() returns table (releve_le timestamptz, ajoutes integer, erreur text, maj_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.releve_le, r.ajoutes, r.erreur, r.maj_le from public.releve_banque r where public.est_du_bureau()
$$;

alter table public.ecritures drop constraint ecritures_source_check;
alter table public.ecritures add constraint ecritures_source_check check (source in (
  'facture', 'avoir', 'paiement', 'frais', 'remboursement', 'don', 'depense', 'reglement', 'banque', 'manuelle', 'a_nouveau', 'contrepassation'));

-- Une ligne de trésorerie qui peut recevoir un mouvement : au 512, d'une écriture vivante (ni contre-passée, ni
-- contre-passation), hors à-nouveau, pas déjà reliée.
create function public.ligne_banque_libre(p_ligne uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
    where l.id = p_ligne and l.compte = '512' and e.annulee_par is null and e.annule is null and e.journal <> 'AN'
      and not exists (select 1 from public.mouvements_banque m where m.ligne = l.id))
$$;

-- Le rapprochement automatique, quand il n'y a pas de doute. D'abord, un mouvement relié à une écriture
-- contre-passée depuis redevient libre.
create function public.rapprocher_auto() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_m record;
  v_ligne uuid;
  v_n integer := 0;
  v_texte text;
begin
  update public.mouvements_banque m set ligne = null, auto = true, rapproche_le = null, rapproche_par = null
  where m.ligne is not null and exists (
    select 1 from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
    where l.id = m.ligne and e.annulee_par is not null);

  for v_m in select * from public.mouvements_banque where ligne is null and le >= public.debut_compta() order by le, id loop
    v_texte := upper(regexp_replace(v_m.libelle || ' ' || coalesce(v_m.reference, ''), '[^A-Za-z0-9]', '', 'g'));
    -- Le numéro de la pièce (F-2026-003) cité dans le libellé ou la référence, et le bon montant.
    select l.id into v_ligne
    from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
    where public.ligne_banque_libre(l.id) and not (l.id = any (v_m.ecartees)) and e.piece_ref is not null
      and char_length(regexp_replace(e.piece_ref, '[^A-Za-z0-9]', '', 'g')) >= 6
      and (case when v_m.montant > 0 then l.debit else l.credit end) = abs(v_m.montant)
      and position(upper(regexp_replace(e.piece_ref, '[^A-Za-z0-9]', '', 'g')) in v_texte) > 0
    order by abs(e.le - v_m.le), l.id limit 1;
    -- Sinon : une seule écriture du bon montant à 15 jours près, et aucun autre mouvement libre ne lui ressemble.
    if v_ligne is null then
      select min(l.id::text)::uuid into v_ligne
      from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where public.ligne_banque_libre(l.id) and not (l.id = any (v_m.ecartees))
        and (case when v_m.montant > 0 then l.debit else l.credit end) = abs(v_m.montant)
        and abs(e.le - v_m.le) <= 15
      having count(*) = 1;
      if v_ligne is not null and exists (
          select 1 from public.mouvements_banque m2, public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
          where l.id = v_ligne and m2.id <> v_m.id and m2.ligne is null and m2.montant = v_m.montant and abs(e.le - m2.le) <= 15) then
        v_ligne := null;
      end if;
    end if;
    if v_ligne is not null then
      update public.mouvements_banque set ligne = v_ligne, auto = true, rapproche_le = now(), rapproche_par = null where id = v_m.id;
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- Rapprocher après chaque écriture (un paiement noté, un frais remboursé, une dépense réglée, une contre-passation),
-- une fois l'opération finie.
create function public.rapprocher_apres() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.mouvements_banque where ligne is null)
     or exists (select 1 from public.mouvements_banque m join public.lignes_ecriture l on l.id = m.ligne where l.ecriture = new.id) then
    perform public.rapprocher_auto();
  end if;
  return null;
end $$;
create constraint trigger ecritures_rapprocher after insert or update on public.ecritures
  deferrable initially deferred for each row execute function public.rapprocher_apres();

-- Le serveur range les mouvements relevés chez Qonto (ceux déjà là ne changent pas), note le relevé, puis rapproche.
create function public.ranger_mouvements(p_mouvements jsonb, p_erreur text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer := 0;
begin
  if p_erreur is null then
    with nouveaux as (
      insert into public.mouvements_banque (id, compte, le, montant, libelle, reference)
      select m ->> 'id', m ->> 'compte', (m ->> 'le')::date, round((m ->> 'montant')::numeric, 2),
             left(coalesce(nullif(btrim(m ->> 'libelle'), ''), 'Mouvement'), 200), left(nullif(btrim(m ->> 'reference'), ''), 140)
      from jsonb_array_elements(coalesce(p_mouvements, '[]'::jsonb)) m
      where round((m ->> 'montant')::numeric, 2) <> 0
      on conflict (id) do nothing
      returning 1
    )
    select count(*) into v_n from nouveaux;
  end if;
  insert into public.releve_banque (id, releve_le, ajoutes, erreur)
  values (1, case when p_erreur is null then now() end, v_n, left(p_erreur, 300))
  on conflict (id) do update set
    releve_le = case when p_erreur is null then now() else releve_banque.releve_le end,
    ajoutes = case when p_erreur is null then v_n else releve_banque.ajoutes end,
    erreur = left(p_erreur, 300), maj_le = now();
  if v_n > 0 then
    perform public.rapprocher_auto();
  end if;
  return v_n;
end $$;

create function public.exiger_tresorerie() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.traite_les_frais() then
    raise exception 'Réservé au trésorier et aux administrateurs' using errcode = '42501';
  end if;
end $$;

-- Relier un mouvement à une ligne de banque (même sens, même montant).
create function public.rapprocher_mouvement(p_mouvement text, p_ligne uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.mouvements_banque;
  v_l public.lignes_ecriture;
begin
  perform public.exiger_tresorerie();
  select * into v_m from public.mouvements_banque where id = p_mouvement for update;
  if not found or v_m.ligne is not null then
    raise exception 'Mouvement introuvable ou déjà rapproché' using errcode = 'P0002';
  end if;
  select * into v_l from public.lignes_ecriture where id = p_ligne;
  if not found or not public.ligne_banque_libre(p_ligne)
     or (case when v_m.montant > 0 then v_l.debit else v_l.credit end) <> abs(v_m.montant) then
    raise exception 'Cette écriture ne correspond pas au mouvement' using errcode = 'BT014';
  end if;
  update public.mouvements_banque set ligne = p_ligne, auto = false, rapproche_le = now(), rapproche_par = public.membre_courant_id()
  where id = p_mouvement;
end $$;

-- Séparer un mouvement de son écriture. Si l'écriture avait été passée pour ce mouvement (don, frais bancaires…),
-- elle est contre-passée : elle n'a plus de raison d'être.
create function public.separer_mouvement(p_mouvement text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.mouvements_banque;
  v_e public.ecritures;
begin
  perform public.exiger_tresorerie();
  select * into v_m from public.mouvements_banque where id = p_mouvement for update;
  if not found or v_m.ligne is null then
    raise exception 'Mouvement introuvable ou pas rapproché' using errcode = 'P0002';
  end if;
  select e.* into v_e from public.ecritures e join public.lignes_ecriture l on l.ecriture = e.id where l.id = v_m.ligne;
  update public.mouvements_banque set ligne = null, auto = false, rapproche_le = null, rapproche_par = null,
    ecartees = case when v_e.source = 'banque' then ecartees else array_append(ecartees, v_m.ligne) end
  where id = p_mouvement;
  if v_e.source = 'banque' and v_e.annulee_par is null then
    perform public.contrepasser(v_e.id, v_m.le, 'Annulation · ' || v_e.libelle);
  end if;
end $$;

-- Un mouvement sans pièce dans l'appli : une entrée (don, cotisation, subvention, autre recette) ou une sortie
-- (frais bancaires). L'écriture (512 / 7xx, ou 627 / 512) est passée et reliée au mouvement.
create function public.passer_mouvement(p_mouvement text, p_nature text, p_libelle text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.mouvements_banque;
  v_compte text := case p_nature when 'don' then '7541' when 'cotisation' then '756' when 'subvention' then '740'
                                 when 'recette' then '758' when 'frais_bancaires' then '627' end;
  v_nom text := case p_nature when 'don' then 'Don' when 'cotisation' then 'Cotisation' when 'subvention' then 'Subvention'
                              when 'recette' then 'Recette' when 'frais_bancaires' then 'Frais bancaires' end;
  v_libelle text;
  v_id uuid;
begin
  perform public.exiger_tresorerie();
  if v_compte is null then
    raise exception 'Nature inconnue' using errcode = '22023';
  end if;
  select * into v_m from public.mouvements_banque where id = p_mouvement for update;
  if not found or v_m.ligne is not null then
    raise exception 'Mouvement introuvable ou déjà rapproché' using errcode = 'P0002';
  end if;
  if (p_nature = 'frais_bancaires') <> (v_m.montant < 0) then
    raise exception 'Ce mouvement n''est pas dans ce sens' using errcode = '22023';
  end if;
  v_libelle := left(v_nom || ' · ' || coalesce(nullif(btrim(p_libelle), ''), v_m.libelle), 200);
  v_id := public.passer_ecriture('BQ', v_m.le, v_libelle, null, null, 'banque', null,
    case when v_m.montant > 0 then jsonb_build_array(
      jsonb_build_object('compte', '512', 'debit', v_m.montant, 'libelle', v_libelle),
      jsonb_build_object('compte', v_compte, 'credit', v_m.montant, 'libelle', v_libelle))
    else jsonb_build_array(
      jsonb_build_object('compte', v_compte, 'debit', -v_m.montant, 'libelle', v_libelle),
      jsonb_build_object('compte', '512', 'credit', -v_m.montant, 'libelle', v_libelle)) end);
  update public.mouvements_banque set ligne = (select l.id from public.lignes_ecriture l where l.ecriture = v_id and l.compte = '512'),
    auto = false, rapproche_le = now(), rapproche_par = public.membre_courant_id()
  where id = p_mouvement;
  return v_id;
end $$;

revoke all on function public.ligne_banque_libre(uuid), public.rapprocher_auto(), public.rapprocher_apres(),
  public.ranger_mouvements(jsonb, text), public.exiger_tresorerie() from public, anon, authenticated;
grant execute on function public.ranger_mouvements(jsonb, text) to service_role;
revoke all on function public.dernier_releve_banque(), public.rapprocher_mouvement(text, uuid), public.separer_mouvement(text),
  public.passer_mouvement(text, text, text) from public, anon;
grant execute on function public.dernier_releve_banque(), public.rapprocher_mouvement(text, uuid), public.separer_mouvement(text),
  public.passer_mouvement(text, text, text) to authenticated;
