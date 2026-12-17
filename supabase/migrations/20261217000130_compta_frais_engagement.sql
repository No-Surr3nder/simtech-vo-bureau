-- Les frais avancés par un membre, en comptabilité d'engagement, et sans justificatif quand il n'y en a pas.
--
-- Un frais envoyé est une dépense de l'asso et une dette envers le membre (467) dès qu'il est déclaré,
-- même s'il n'est pas encore remboursé (les avances faites avant l'ouverture du compte, par exemple).
-- Le remboursement solde la dette (467 → banque) et se lettre avec elle. Un frais refusé ou retiré est
-- contre-passé ; un remboursement rouvert aussi.
--
-- Un frais sans justificatif (ticket perdu, péage sans ticket) est accepté avec sa raison, visible du trésorier.

alter table public.frais alter column justificatif drop not null;
alter table public.frais add column sans_justificatif text check (sans_justificatif is null or char_length(sans_justificatif) <= 300);
alter table public.frais add constraint frais_justifie
  check (justificatif is not null or char_length(btrim(coalesce(sans_justificatif, ''))) >= 3);

alter table public.ecritures drop constraint ecritures_source_check;
alter table public.ecritures add constraint ecritures_source_check check (source in (
  'facture', 'avoir', 'paiement', 'frais', 'remboursement', 'depense', 'reglement', 'manuelle', 'a_nouveau', 'contrepassation'));

-- La ligne vivante d'un compte pour un événement.
create function public.ligne_compte(p_source text, p_source_id uuid, p_compte text) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.id from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
  where e.source = p_source and e.source_id = p_source_id and e.annulee_par is null and l.compte = p_compte
  order by l.ordre limit 1
$$;

-- Une contre-passation lettre chaque ligne de tiers avec son inverse ; ce que la ligne annulée soldait redevient ouvert.
create or replace function public.contrepasser(p_ecriture uuid, p_le date, p_libelle text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_e public.ecritures;
  v_id uuid;
  v_l record;
begin
  select * into v_e from public.ecritures where id = p_ecriture for update;
  if not found then
    raise exception 'Écriture introuvable' using errcode = 'P0002';
  end if;
  if v_e.annulee_par is not null or v_e.source = 'contrepassation' then
    raise exception 'Cette écriture est déjà contre-passée' using errcode = 'BT012';
  end if;
  v_id := public.passer_ecriture(v_e.journal, p_le, p_libelle, v_e.piece_ref, v_e.piece_le, 'contrepassation', v_e.source_id,
    (select jsonb_agg(jsonb_build_object('compte', l.compte, 'debit', l.credit, 'credit', l.debit, 'tiers', l.tiers,
                                         'tiers_libelle', l.tiers_libelle, 'libelle', l.libelle) order by l.ordre)
     from public.lignes_ecriture l where l.ecriture = p_ecriture),
    p_ecriture);
  update public.ecritures set annulee_par = v_id where id = p_ecriture;
  for v_l in select l.id, l.ordre, l.compte, l.lettre from public.lignes_ecriture l where l.ecriture = p_ecriture and l.tiers is not null loop
    if v_l.lettre is not null then
      update public.lignes_ecriture set lettre = null, lettre_le = null where compte = v_l.compte and lettre = v_l.lettre;
    end if;
    perform public.lettrer(array[v_l.id, (select r.id from public.lignes_ecriture r where r.ecriture = v_id and r.ordre = v_l.ordre)]);
  end loop;
  return v_id;
end $$;

-- La dépense et la dette envers le membre, datées du ticket.
create or replace function public.ecrire_frais(p_frais uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_compte text;
  v_libelle text;
begin
  select r.*, m.prenom || ' ' || m.nom as qui into v_r from public.frais r join public.membres m on m.id = r.membre where r.id = p_frais;
  if not found or v_r.etat = 'refuse'
     or exists (select 1 from public.ecritures where source = 'frais' and source_id = p_frais and annulee_par is null) then
    return null;
  end if;
  select compte into v_compte from public.comptes_par_categorie where domaine = 'frais' and categorie = v_r.categorie::text;
  v_libelle := 'Frais · ' || v_r.qui || ' · ' || public.libelle_frais(v_r.montant, v_r.categorie)
               || case when v_r.justificatif is null then ' · sans justificatif' else '' end;
  return public.passer_ecriture('OD', v_r.le, v_libelle, null, v_r.le, 'frais', p_frais,
    jsonb_build_array(
      jsonb_build_object('compte', coalesce(v_compte, '628'), 'debit', v_r.montant, 'libelle', v_libelle),
      jsonb_build_object('compte', '467', 'credit', v_r.montant, 'tiers', v_r.membre, 'tiers_libelle', v_r.qui, 'libelle', v_libelle)));
end $$;

-- Le remboursement : la banque paie le membre, la dette est soldée et lettrée.
create function public.ecrire_remboursement(p_frais uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_libelle text;
  v_id uuid;
begin
  select r.*, m.prenom || ' ' || m.nom as qui into v_r from public.frais r join public.membres m on m.id = r.membre where r.id = p_frais;
  if not found or v_r.etat is distinct from 'rembourse' or v_r.rembourse_le is null
     or exists (select 1 from public.ecritures where source = 'remboursement' and source_id = p_frais and annulee_par is null) then
    return null;
  end if;
  v_libelle := 'Remboursement · ' || v_r.qui || ' · ' || public.libelle_frais(v_r.montant, v_r.categorie);
  v_id := public.passer_ecriture('BQ', v_r.rembourse_le, v_libelle, null, v_r.le, 'remboursement', p_frais,
    jsonb_build_array(
      jsonb_build_object('compte', '467', 'debit', v_r.montant, 'tiers', v_r.membre, 'tiers_libelle', v_r.qui, 'libelle', v_libelle),
      jsonb_build_object('compte', '512', 'credit', v_r.montant, 'libelle', v_libelle)));
  perform public.lettrer(array[public.ligne_compte('frais', p_frais, '467'), public.ligne_compte('remboursement', p_frais, '467')]);
  return v_id;
end $$;

create function public.contrepasser_vivante(p_source text, p_source_id uuid, p_libelle text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from public.ecritures where source = p_source and source_id = p_source_id and annulee_par is null;
  if v_id is null then
    return null;
  end if;
  return public.contrepasser(v_id, (now() at time zone 'Europe/Paris')::date, p_libelle);
end $$;

-- Le déclencheur des frais : déclaré, remboursé, rouvert, refusé, retiré.
create or replace function public.compta_frais() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.ecrire_frais(new.id);
    return null;
  end if;
  if tg_op = 'DELETE' then
    perform public.contrepasser_vivante('frais', old.id, 'Frais retiré · ' || public.libelle_frais(old.montant, old.categorie));
    return null;
  end if;
  if old.etat = 'rembourse' and new.etat is distinct from 'rembourse' then
    perform public.contrepasser_vivante('remboursement', new.id, 'Remboursement annulé · ' || public.libelle_frais(old.montant, old.categorie));
  end if;
  if new.etat = 'refuse' and old.etat is distinct from 'refuse' then
    perform public.contrepasser_vivante('frais', new.id, 'Frais refusé · ' || public.libelle_frais(old.montant, old.categorie));
  elsif old.etat = 'refuse' and new.etat is distinct from 'refuse' then
    perform public.ecrire_frais(new.id);
  end if;
  if new.etat = 'rembourse' and old.etat is distinct from 'rembourse' then
    perform public.ecrire_frais(new.id);
    perform public.ecrire_remboursement(new.id);
  end if;
  return null;
end $$;
drop trigger frais_compta on public.frais;
create trigger frais_compta after insert or update or delete on public.frais for each row execute function public.compta_frais();

-- Déclarer un frais, avec son justificatif ou la raison de son absence.
drop function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text);
create function public.declarer_frais(p_justificatif text, p_montant numeric, p_categorie public.categorie_frais, p_le date,
                                      p_evenement uuid, p_note text, p_sans_justificatif text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
  v_t record;
  v_sans text := nullif(btrim(coalesce(p_sans_justificatif, '')), '');
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  if p_justificatif is null then
    if v_sans is null or char_length(v_sans) < 3 then
      raise exception 'Dis pourquoi il n''y a pas de justificatif' using errcode = 'BT020';
    end if;
  elsif split_part(p_justificatif, '/', 1) <> v_moi::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'justificatifs' and o.name = p_justificatif and o.owner_id = auth.uid()::text) then
    raise exception 'Justificatif introuvable' using errcode = 'P0002';
  end if;
  if p_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Date à venir' using errcode = '22023';
  end if;
  -- Une session : celle de son équipe (ou n'importe quelle formation, pour le bureau).
  if p_evenement is not null and not exists (
      select 1 from public.evenements e where e.id = p_evenement and e.sorte = 'formation'
        and (public.est_du_bureau() or exists (select 1 from public.equipes q where q.evenement = e.id and q.membre = v_moi))) then
    raise exception 'Session introuvable' using errcode = 'P0002';
  end if;
  insert into public.frais (membre, montant, categorie, le, evenement, note, justificatif, sans_justificatif)
  values (v_moi, p_montant, p_categorie, p_le, p_evenement, nullif(btrim(coalesce(p_note, '')), ''), p_justificatif,
          case when p_justificatif is null then left(v_sans, 300) end)
  returning id into v_id;
  -- Le trésorier est prévenu ; s'il n'y en a pas (ou si c'est lui qui demande), les administrateurs.
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier'
               or (m.est_admin and not exists (select 1 from public.membres t where t.actif and t.role = 'tresorier' and t.id <> v_moi))) loop
    perform public.notifier(v_t.id, 'frais', public.prenom_acteur() || ' demande un remboursement',
      public.libelle_frais(p_montant, p_categorie) || case when p_justificatif is null then ' · sans justificatif' else '' end, '/frais/' || v_id);
  end loop;
  return v_id;
end $$;

revoke all on function public.ligne_compte(text, uuid, text), public.contrepasser(uuid, date, text), public.ecrire_frais(uuid),
  public.ecrire_remboursement(uuid), public.contrepasser_vivante(text, uuid, text), public.compta_frais()
from public, anon, authenticated;
revoke all on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text, text) from public, anon;
grant execute on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text, text) to authenticated;

-- Reprise : les frais déjà envoyés ou remboursés passent leurs écritures (aucun au moment de cette migration).
do $$
declare
  v record;
begin
  for v in select id from public.frais where etat in ('envoye', 'rembourse') order by le, envoye_le loop
    perform public.ecrire_frais(v.id);
    perform public.ecrire_remboursement(v.id);
  end loop;
end $$;
