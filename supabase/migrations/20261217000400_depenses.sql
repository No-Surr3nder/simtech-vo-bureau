-- Les dépenses de l'asso, payées par l'asso (assurance, matériel, abonnements, hébergement…), avec la facture
-- du fournisseur ou la raison de son absence. Un membre qui paie de sa poche fait une note de frais, pas une dépense.
--
-- En compta : la charge et la dette au fournisseur (401, un compte auxiliaire par fournisseur) à la date de la
-- facture, puis le règlement (401 → banque, ou caisse en espèces), lettrés. Corriger une dépense contre-passe et
-- réécrit ; la retirer contre-passe. Le bureau la saisit ; son auteur, le trésorier ou un administrateur la corrige.

-- 20 Mo par facture, un PDF ou une photo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('depenses', 'depenses', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);

insert into public.comptes_par_categorie (domaine, categorie, compte) values
  ('depense', 'materiel', '6063'), ('depense', 'fournitures', '6064'), ('depense', 'assurance', '616'),
  ('depense', 'abonnements', '651'), ('depense', 'communication', '623'), ('depense', 'banque', '627'),
  ('depense', 'telecom', '626'), ('depense', 'honoraires', '6226'), ('depense', 'location', '613'),
  ('depense', 'deplacements', '6251'), ('depense', 'receptions', '6257'), ('depense', 'autre', '628');

create table public.fournisseurs (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 1 and 160),
  cree_le timestamptz not null default now()
);
comment on table public.fournisseurs is 'Les fournisseurs de l''asso (un compte auxiliaire 401 chacun), créés à la première dépense.';
create unique index fournisseurs_nom_idx on public.fournisseurs (lower(btrim(nom)));

create table public.depenses (
  id uuid primary key default gen_random_uuid(),
  fournisseur uuid not null references public.fournisseurs (id),
  objet text not null check (char_length(btrim(objet)) between 1 and 200),
  categorie text not null check (categorie in ('materiel', 'fournitures', 'assurance', 'abonnements', 'communication', 'banque',
                                              'telecom', 'honoraires', 'location', 'deplacements', 'receptions', 'autre')),
  montant numeric(10, 2) not null check (montant > 0 and montant <= 100000),
  -- La date de la facture du fournisseur, et son numéro s'il y en a un.
  le date not null check (le >= date '2020-01-01'),
  reference text check (reference is null or char_length(reference) <= 60),
  -- « <identifiant>/<nom> » dans le tiroir « depenses ».
  justificatif text unique check (justificatif is null or justificatif ~ '^[0-9a-f-]{36}/[^/]{1,200}$'),
  sans_justificatif text check (sans_justificatif is null or char_length(sans_justificatif) <= 300),
  payee_le date,
  moyen text check (moyen is null or moyen in ('carte', 'virement', 'prelevement', 'cheque', 'especes')),
  note text check (note is null or char_length(note) <= 500),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint depenses_justifiee check (justificatif is not null or char_length(btrim(coalesce(sans_justificatif, ''))) >= 3),
  constraint depenses_reglement check ((payee_le is null) = (moyen is null))
);
comment on table public.depenses is 'Les dépenses payées par l''asso, avec leur facture (tiroir « depenses ») ou la raison de son absence.';
create index depenses_fournisseur_idx on public.depenses (fournisseur);
create index depenses_cree_par_idx on public.depenses (cree_par);
create index depenses_le_idx on public.depenses (le desc);

alter table public.fournisseurs enable row level security;
alter table public.depenses enable row level security;
revoke all on public.fournisseurs, public.depenses from anon, authenticated;
grant select on public.fournisseurs, public.depenses to authenticated;
create policy "Le bureau voit les fournisseurs" on public.fournisseurs for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les dépenses" on public.depenses for select to authenticated using ((select public.est_du_bureau()));
create trigger depenses_maj_le before update on public.depenses for each row execute function public.toucher_maj_le();
create trigger depenses_journal after insert or update or delete on public.depenses for each row execute function public.journaliser();
create trigger fournisseurs_journal after insert or update or delete on public.fournisseurs for each row execute function public.journaliser();

-- Le tiroir : le bureau dépose et lit ; on n'efface qu'une facture qu'aucune dépense ne garde.
create policy "Le bureau dépose les factures des dépenses" on storage.objects for insert to authenticated
  with check (bucket_id = 'depenses' and (select public.est_du_bureau()) and name ~ '^[0-9a-f-]{36}/[^/]{1,200}$');
create policy "Le bureau lit les factures des dépenses" on storage.objects for select to authenticated
  using (bucket_id = 'depenses' and (select public.est_du_bureau()));
create policy "Le bureau efface une facture sans dépense" on storage.objects for delete to authenticated
  using (bucket_id = 'depenses' and (select public.est_du_bureau()) and not exists (select 1 from public.depenses d where d.justificatif = name));

-- La charge et la dette au fournisseur, à la date de la facture.
create function public.ecrire_depense(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
  v_compte text;
  v_libelle text;
begin
  select d.*, f.nom as fournisseur_nom into v_d from public.depenses d join public.fournisseurs f on f.id = d.fournisseur where d.id = p_id;
  if not found or exists (select 1 from public.ecritures where source = 'depense' and source_id = p_id and annulee_par is null) then
    return null;
  end if;
  select compte into v_compte from public.comptes_par_categorie where domaine = 'depense' and categorie = v_d.categorie;
  v_libelle := 'Dépense · ' || v_d.fournisseur_nom || ' · ' || v_d.objet || case when v_d.justificatif is null then ' · sans justificatif' else '' end;
  return public.passer_ecriture('AC', v_d.le, v_libelle, v_d.reference, v_d.le, 'depense', p_id,
    jsonb_build_array(
      jsonb_build_object('compte', coalesce(v_compte, '628'), 'debit', v_d.montant, 'libelle', v_libelle),
      jsonb_build_object('compte', '401', 'credit', v_d.montant, 'tiers', v_d.fournisseur, 'tiers_libelle', v_d.fournisseur_nom, 'libelle', v_libelle)));
end $$;

-- Le règlement : la banque (ou la caisse) paie le fournisseur, lettré avec la dette.
create function public.ecrire_reglement(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
  v_libelle text;
  v_id uuid;
begin
  select d.*, f.nom as fournisseur_nom into v_d from public.depenses d join public.fournisseurs f on f.id = d.fournisseur where d.id = p_id;
  if not found or v_d.payee_le is null
     or exists (select 1 from public.ecritures where source = 'reglement' and source_id = p_id and annulee_par is null) then
    return null;
  end if;
  v_libelle := 'Règlement · ' || v_d.fournisseur_nom || ' · ' || v_d.objet;
  v_id := public.passer_ecriture('BQ', v_d.payee_le, v_libelle, v_d.reference, v_d.le, 'reglement', p_id,
    jsonb_build_array(
      jsonb_build_object('compte', '401', 'debit', v_d.montant, 'tiers', v_d.fournisseur, 'tiers_libelle', v_d.fournisseur_nom, 'libelle', v_libelle),
      jsonb_build_object('compte', case when v_d.moyen = 'especes' then '530' else '512' end, 'credit', v_d.montant, 'libelle', v_libelle)));
  perform public.lettrer(array[public.ligne_compte('depense', p_id, '401'), public.ligne_compte('reglement', p_id, '401')]);
  return v_id;
end $$;

-- Le déclencheur : enregistrée, corrigée, réglée, retirée.
create function public.compta_depense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.ecrire_depense(new.id);
    perform public.ecrire_reglement(new.id);
    return null;
  end if;
  if tg_op = 'DELETE' then
    perform public.contrepasser_vivante('reglement', old.id, 'Dépense retirée · règlement annulé');
    perform public.contrepasser_vivante('depense', old.id, 'Dépense retirée');
    return null;
  end if;
  if (new.fournisseur, new.objet, new.categorie, new.montant, new.le, new.reference, new.justificatif is null)
     is distinct from (old.fournisseur, old.objet, old.categorie, old.montant, old.le, old.reference, old.justificatif is null) then
    perform public.contrepasser_vivante('reglement', new.id, 'Dépense corrigée · ancien règlement');
    perform public.contrepasser_vivante('depense', new.id, 'Dépense corrigée · ancienne écriture');
    perform public.ecrire_depense(new.id);
    perform public.ecrire_reglement(new.id);
  elsif (new.payee_le, new.moyen) is distinct from (old.payee_le, old.moyen) then
    perform public.contrepasser_vivante('reglement', new.id, 'Règlement corrigé');
    perform public.ecrire_reglement(new.id);
  end if;
  return null;
end $$;
create trigger depenses_compta after insert or update or delete on public.depenses for each row execute function public.compta_depense();

-- Qui corrige ou retire une dépense : son auteur, le trésorier, un administrateur.
create function public.exiger_auteur_depense(p_id uuid) returns public.depenses
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.depenses;
begin
  perform public.exiger_bureau();
  select * into v_d from public.depenses where id = p_id for update;
  if not found then
    raise exception 'Dépense introuvable' using errcode = 'P0002';
  end if;
  if v_d.cree_par is distinct from public.membre_courant_id() and not public.traite_les_frais() then
    raise exception 'Réservé à son auteur, au trésorier et aux administrateurs' using errcode = '42501';
  end if;
  return v_d;
end $$;

-- Enregistrer (p_id nul) ou corriger une dépense. Le fournisseur est retrouvé par son nom, ou créé.
create function public.enregistrer_depense(p_id uuid, p_fournisseur text, p_objet text, p_categorie text, p_montant numeric, p_le date,
                                           p_reference text, p_justificatif text, p_sans_justificatif text, p_payee_le date, p_moyen text,
                                           p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_nom text := btrim(coalesce(p_fournisseur, ''));
  v_fournisseur uuid;
  v_id uuid;
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_t record;
  v_sans text := nullif(btrim(coalesce(p_sans_justificatif, '')), '');
begin
  perform public.exiger_bureau();
  if char_length(v_nom) not between 1 and 160 then
    raise exception 'Le fournisseur est attendu' using errcode = '22023';
  end if;
  if p_le is null or p_le > v_aujourdhui or (p_payee_le is not null and p_payee_le > v_aujourdhui) then
    raise exception 'Date à venir' using errcode = '22023';
  end if;
  if (p_payee_le is null) <> (p_moyen is null) then
    raise exception 'Date et moyen de paiement vont ensemble' using errcode = '22023';
  end if;
  if p_justificatif is null and (v_sans is null or char_length(v_sans) < 3) then
    raise exception 'Dis pourquoi il n''y a pas de facture' using errcode = 'BT020';
  end if;
  if p_id is not null then
    perform public.exiger_auteur_depense(p_id);
    if p_justificatif is distinct from (select justificatif from public.depenses where id = p_id) then
      raise exception 'La facture d''une dépense ne se change pas ici' using errcode = '22023';
    end if;
  elsif p_justificatif is not null and not exists (
      select 1 from storage.objects o where o.bucket_id = 'depenses' and o.name = p_justificatif and o.owner_id = auth.uid()::text) then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;

  select id into v_fournisseur from public.fournisseurs where lower(btrim(nom)) = lower(v_nom);
  if v_fournisseur is null then
    insert into public.fournisseurs (nom) values (v_nom) returning id into v_fournisseur;
  end if;

  if p_id is null then
    insert into public.depenses (fournisseur, objet, categorie, montant, le, reference, justificatif, sans_justificatif, payee_le, moyen, note, cree_par)
    values (v_fournisseur, btrim(p_objet), p_categorie, round(p_montant, 2), p_le, nullif(btrim(coalesce(p_reference, '')), ''), p_justificatif,
            case when p_justificatif is null then left(v_sans, 300) end, p_payee_le, p_moyen, nullif(btrim(coalesce(p_note, '')), ''), v_moi)
    returning id into v_id;
    for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier' or m.est_admin) loop
      perform public.notifier(v_t.id, 'frais', public.prenom_acteur() || ' a noté une dépense',
        replace(to_char(round(p_montant, 2), 'FM999990.00'), '.', ',') || ' € · ' || v_nom
          || case when p_justificatif is null then ' · sans facture' else '' end, '/depenses/' || v_id);
    end loop;
    return v_id;
  end if;

  update public.depenses set fournisseur = v_fournisseur, objet = btrim(p_objet), categorie = p_categorie, montant = round(p_montant, 2), le = p_le,
    reference = nullif(btrim(coalesce(p_reference, '')), ''), sans_justificatif = case when justificatif is null then left(v_sans, 300) end,
    payee_le = p_payee_le, moyen = p_moyen, note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_id;
  return p_id;
end $$;

-- Noter (ou annuler, avec une date nulle) le règlement d'une dépense.
create function public.regler_depense(p_id uuid, p_le date, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_auteur_depense(p_id);
  if (p_le is null) <> (p_moyen is null) or p_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Date et moyen de paiement' using errcode = '22023';
  end if;
  update public.depenses set payee_le = p_le, moyen = p_moyen where id = p_id;
end $$;

-- Retirer une dépense (une erreur, un doublon) : sa compta est contre-passée ; rend le chemin de sa facture à effacer.
create function public.retirer_depense(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.depenses;
begin
  v_d := public.exiger_auteur_depense(p_id);
  delete from public.depenses where id = p_id;
  return v_d.justificatif;
end $$;

revoke all on function public.ecrire_depense(uuid), public.ecrire_reglement(uuid), public.compta_depense() from public, anon, authenticated;
revoke all on function public.exiger_auteur_depense(uuid),
  public.enregistrer_depense(uuid, text, text, text, numeric, date, text, text, text, date, text, text),
  public.regler_depense(uuid, date, text), public.retirer_depense(uuid) from public, anon;
grant execute on function public.enregistrer_depense(uuid, text, text, text, numeric, date, text, text, text, date, text, text),
  public.regler_depense(uuid, date, text), public.retirer_depense(uuid) to authenticated;
