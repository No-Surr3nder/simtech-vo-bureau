-- Étape 3 : les factures. Préparées depuis le devis accepté (lignes recopiées, ajustables : le
-- nombre réel de stagiaires), validées par deux avis comme les devis, numérotées F-AAAA-NNN sans
-- trou, rangées en PDF avec leur empreinte, envoyées (mail ou Chorus Pro), puis payées.

create type public.statut_facture as enum ('brouillon', 'premier_avis', 'validee', 'envoyee', 'payee', 'annulee');

create table public.factures (
  id uuid primary key default gen_random_uuid(),
  dossier uuid not null references public.dossiers (id) on delete restrict,
  devis uuid references public.devis (id) on delete restrict,
  numero text unique check (numero is null or numero ~ '^F-[0-9]{4}-[0-9]{3,}$'),
  statut public.statut_facture not null default 'brouillon',
  objet text not null check (char_length(btrim(objet)) between 1 and 300),
  -- Dates d'exécution de la prestation (mention obligatoire).
  prestation_du date,
  prestation_au date,
  -- Personne publique : numéro d'engagement (bon de commande) et code service, pour Chorus Pro.
  engagement text check (engagement is null or char_length(engagement) <= 50),
  code_service text check (code_service is null or char_length(code_service) <= 100),
  mentions text check (mentions is null or char_length(mentions) <= 1000),
  emis_le date,
  echeance date,
  client jsonb,
  total numeric(12, 2),
  avis1_par uuid references public.membres (id),
  avis1_le timestamptz,
  avis2_par uuid references public.membres (id),
  avis2_le timestamptz,
  pdf_chemin text,
  pdf_empreinte text check (pdf_empreinte is null or pdf_empreinte ~ '^[0-9a-f]{64}$'),
  envoyee_le timestamptz,
  envoyee_par text check (envoyee_par is null or envoyee_par in ('mail', 'chorus', 'autre')),
  envoyee_a text check (envoyee_a is null or char_length(envoyee_a) <= 300),
  payee_le date,
  paiement text check (paiement is null or char_length(paiement) <= 200),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint factures_dates check (prestation_au is null or prestation_du is null or prestation_au >= prestation_du)
);
comment on table public.factures is 'Factures d''un dossier, depuis le devis accepté. Figées (numéro, client, PDF) une fois validées par deux membres. Une erreur se corrige par un avoir.';
create index factures_dossier_idx on public.factures (dossier);
-- Une seule facture en cours par devis (une facture annulée par avoir libère la place).
create unique index factures_devis_active_idx on public.factures (devis) where devis is not null and statut <> 'annulee';

create table public.factures_lignes (
  id uuid primary key default gen_random_uuid(),
  facture uuid not null references public.factures (id) on delete cascade,
  ordre smallint not null,
  code text references public.prestations (code),
  libelle text not null check (char_length(btrim(libelle)) between 1 and 200),
  detail text check (detail is null or char_length(detail) <= 300),
  unite public.unite_prestation not null default 'forfait',
  stagiaires smallint check (stagiaires is null or stagiaires between 1 and 99),
  jours smallint check (jours is null or jours between 1 and 30),
  quantite numeric(10, 2) not null check (quantite > 0 and quantite <= 9999),
  prix numeric(10, 2) check (prix is null or prix >= 0),
  unique (facture, ordre)
);
create index factures_lignes_facture_idx on public.factures_lignes (facture, ordre);

alter table public.factures enable row level security;
alter table public.factures_lignes enable row level security;
revoke all on public.factures, public.factures_lignes from anon, authenticated;
grant select on public.factures, public.factures_lignes to authenticated;
create policy "Le bureau voit les factures" on public.factures for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les lignes des factures" on public.factures_lignes for select to authenticated using ((select public.est_du_bureau()));
create trigger factures_maj_le before update on public.factures for each row execute function public.toucher_maj_le();
create trigger factures_journal after insert or update or delete on public.factures for each row execute function public.journaliser();
create trigger factures_lignes_journal after insert or update or delete on public.factures_lignes for each row execute function public.journaliser();

create function public.exiger_auteur_facture(p_facture uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dossier uuid;
  v_statut public.statut_facture;
begin
  select dossier, statut into v_dossier, v_statut from public.factures where id = p_facture;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_dossier);
  if v_statut not in ('brouillon', 'premier_avis') then
    raise exception 'Une facture validée ne se modifie plus' using errcode = 'BT002';
  end if;
  return v_dossier;
end $$;
revoke all on function public.exiger_auteur_facture(uuid) from public, anon, authenticated;

-- Préparer la facture d'un devis accepté : objet, lignes et prix recopiés ; dates de la formation.
create function public.creer_facture(p_devis uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
  v_f record;
  v_id uuid;
begin
  select v.id, v.dossier, v.statut, v.objet, v.total into v_d from public.devis v where v.id = p_devis;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_d.dossier);
  if v_d.statut <> 'accepte' then
    raise exception 'Une facture se prépare depuis un devis accepté' using errcode = 'BT006';
  end if;
  if exists (select 1 from public.factures where devis = p_devis and statut <> 'annulee') then
    raise exception 'Ce devis a déjà sa facture' using errcode = 'BT001';
  end if;
  select e.jour, coalesce(e.jour_fin, e.jour) as fin into v_f from public.evenements e
  where e.dossier = v_d.dossier and e.sorte = 'formation' and e.annule_le is null order by e.jour limit 1;
  insert into public.factures (dossier, devis, objet, prestation_du, prestation_au, total, cree_par)
  values (v_d.dossier, p_devis, v_d.objet, v_f.jour, v_f.fin, v_d.total, public.membre_courant_id())
  returning id into v_id;
  insert into public.factures_lignes (facture, ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix)
  select v_id, l.ordre, l.code, l.libelle, l.detail, l.unite, l.stagiaires, l.jours, l.quantite, l.prix
  from public.devis_lignes l where l.devis = p_devis;
  update public.dossiers set etape = 'facture', etape_le = now() where id = v_d.dossier and etape in ('devis', 'formation');
  return v_id;
end $$;

-- Enregistrer le brouillon : en-tête et lignes (prix explicites, repris du devis). Changer efface le premier avis.
create function public.enregistrer_facture(
  p_id uuid, p_objet text, p_prestation_du date, p_prestation_au date, p_engagement text, p_code_service text, p_mentions text, p_lignes jsonb
) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_dossier uuid := public.exiger_auteur_facture(p_id);
  v_ligne jsonb;
  v_ordre smallint := 0;
  v_unite public.unite_prestation;
  v_stagiaires smallint;
  v_jours smallint;
  v_quantite numeric;
  v_prix numeric;
  v_total numeric := 0;
  v_complet boolean := true;
begin
  if jsonb_typeof(coalesce(p_lignes, '[]')) <> 'array' or jsonb_array_length(coalesce(p_lignes, '[]')) > 30 then
    raise exception 'Trente lignes au plus' using errcode = '22023';
  end if;
  update public.factures set
    objet = btrim(p_objet), prestation_du = p_prestation_du, prestation_au = p_prestation_au,
    engagement = nullif(btrim(coalesce(p_engagement, '')), ''), code_service = nullif(btrim(coalesce(p_code_service, '')), ''),
    mentions = nullif(btrim(coalesce(p_mentions, '')), ''), statut = 'brouillon', avis1_par = null, avis1_le = null
  where id = p_id;
  delete from public.factures_lignes where facture = p_id;
  for v_ligne in select * from jsonb_array_elements(coalesce(p_lignes, '[]')) loop
    v_ordre := v_ordre + 1;
    v_unite := coalesce(nullif(v_ligne ->> 'unite', '')::public.unite_prestation, 'forfait');
    v_stagiaires := nullif(v_ligne ->> 'stagiaires', '')::smallint;
    v_jours := nullif(v_ligne ->> 'jours', '')::smallint;
    v_quantite := case when v_unite = 'stagiaire_jour' and v_stagiaires is not null and v_jours is not null
                       then v_stagiaires * v_jours else coalesce(nullif(v_ligne ->> 'quantite', '')::numeric, 1) end;
    v_prix := nullif(v_ligne ->> 'prix', '')::numeric;
    insert into public.factures_lignes (facture, ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix)
    values (p_id, v_ordre, (select code from public.prestations where code = nullif(v_ligne ->> 'code', '')),
            btrim(v_ligne ->> 'libelle'), nullif(btrim(coalesce(v_ligne ->> 'detail', '')), ''), v_unite,
            case when v_unite = 'stagiaire_jour' then v_stagiaires end, case when v_unite = 'stagiaire_jour' then v_jours end,
            v_quantite, v_prix);
    if v_prix is null then v_complet := false; else v_total := v_total + round(v_quantite * v_prix, 2); end if;
  end loop;
  update public.factures set total = case when v_complet and v_ordre > 0 then v_total end where id = p_id;
  return case when v_complet and v_ordre > 0 then v_total end;
end $$;

create function public.supprimer_facture(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_auteur_facture(p_id);
  delete from public.factures where id = p_id and numero is null;
end $$;

-- Ce qui manque avant le premier avis (sortirait en « [à compléter] »).
create function public.manques_facture(p_id uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_f record;
  v_c record;
  v_i jsonb;
  v_m text[] := '{}';
  vide constant text := '';
begin
  select * into v_f from public.factures where id = p_id;
  select c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_c
  from public.dossiers d join public.clients c on c.id = d.client where d.id = v_f.dossier;
  select valeur into v_i from public.reglages where cle = 'identite';
  if not exists (select 1 from public.factures_lignes where facture = p_id) then
    v_m := v_m || 'au moins une ligne'::text;
  elsif v_f.total is null or exists (select 1 from public.factures_lignes where facture = p_id and prix is null) then
    v_m := v_m || 'un prix sur chaque ligne'::text;
  end if;
  if v_f.prestation_du is null then v_m := v_m || 'les dates de la prestation'::text; end if;
  if coalesce(btrim(v_i ->> 'siret'), vide) = vide then v_m := v_m || 'le SIRET de l''asso'::text; end if;
  if coalesce(btrim(v_i #>> '{tva,mention}'), vide) = vide then v_m := v_m || 'la mention TVA'::text; end if;
  if coalesce(btrim(v_i #>> '{banque,iban}'), vide) = vide or coalesce(btrim(v_i #>> '{banque,bic}'), vide) = vide then
    v_m := v_m || 'l''IBAN et le BIC de l''asso'::text;
  end if;
  if v_c.adresse is null or v_c.code_postal is null or v_c.ville is null then v_m := v_m || 'l''adresse du client'::text; end if;
  if v_c.personne_publique and v_c.siret is null then v_m := v_m || 'le SIRET du client'::text; end if;
  return v_m;
end $$;
revoke all on function public.manques_facture(uuid) from public, anon, authenticated;

-- Les deux avis, comme pour les devis. Le second valide : numéro, date d'émission, échéance
-- (délai de paiement des réglages), client figé.
create function public.donner_avis_facture(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_f record;
  v_dos record;
  v_manques text[];
  v_numero text;
  v_texte text;
  v_lien text := '/factures/' || p_id;
  v_delai integer;
  v_m record;
begin
  perform public.exiger_bureau();
  select * into v_f from public.factures where id = p_id for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  select d.responsable, d.clos_le, c.nom, c.service, c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_dos
  from public.dossiers d join public.clients c on c.id = d.client where d.id = v_f.dossier;
  if v_dos.clos_le is not null then
    raise exception 'Le dossier est clos' using errcode = '22023';
  end if;
  if v_f.statut not in ('brouillon', 'premier_avis') then
    raise exception 'Cette facture est déjà validée' using errcode = 'BT002';
  end if;
  v_manques := public.manques_facture(p_id);
  if cardinality(v_manques) > 0 then
    raise exception 'Il manque : %', array_to_string(v_manques, ', ') using errcode = 'BT003';
  end if;
  v_texte := v_dos.nom || ' · ' || v_f.objet;

  if v_f.statut = 'brouillon' then
    if v_dos.responsable is distinct from v_moi then
      raise exception 'Le premier avis est celui du responsable du dossier' using errcode = '42501';
    end if;
    update public.factures set statut = 'premier_avis', avis1_par = v_moi, avis1_le = now() where id = p_id;
    for v_m in select id from public.membres where actif and role <> 'formateur' and id <> v_moi loop
      perform public.notifier(v_m.id, 'dossiers', public.prenom_acteur() || ' demande ton avis sur une facture', v_texte, v_lien, 'avis:' || p_id);
    end loop;
    return null;
  end if;

  if v_f.avis1_par = v_moi then
    raise exception 'Le deuxième avis vient d''un autre membre du bureau' using errcode = 'BT004';
  end if;
  select coalesce((valeur #>> '{conditions_paiement,delai_jours}')::integer, 30) into v_delai from public.reglages where cle = 'identite';
  v_numero := public.prochain_numero('F');
  update public.factures set
    statut = 'validee', avis2_par = v_moi, avis2_le = now(), numero = v_numero,
    emis_le = (now() at time zone 'Europe/Paris')::date,
    echeance = (now() at time zone 'Europe/Paris')::date + coalesce(v_delai, 30),
    client = jsonb_build_object('nom', v_dos.nom, 'service', v_dos.service, 'adresse', v_dos.adresse, 'code_postal', v_dos.code_postal,
                                'ville', v_dos.ville, 'siret', v_dos.siret, 'personne_publique', v_dos.personne_publique)
  where id = p_id;
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
  perform public.notifier(v_f.avis1_par, 'dossiers', public.prenom_acteur() || ' a validé ta facture', v_numero || ' · ' || v_texte || ' : prête à envoyer', v_lien);
  if v_dos.responsable is distinct from v_f.avis1_par then
    perform public.notifier(v_dos.responsable, 'dossiers', public.prenom_acteur() || ' a validé la facture', v_numero || ' · ' || v_texte, v_lien);
  end if;
  return v_numero;
end $$;

create function public.retirer_avis_facture(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.factures set statut = 'brouillon', avis1_par = null, avis1_le = null
  where id = p_id and statut = 'premier_avis' and avis1_par = public.membre_courant_id();
  if not found then
    raise exception 'Il n''y a pas d''avis à retirer' using errcode = '22023';
  end if;
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
end $$;

create function public.archiver_pdf_facture(p_id uuid, p_chemin text, p_empreinte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_f record;
begin
  perform public.exiger_bureau();
  select numero, pdf_chemin, pdf_empreinte into v_f from public.factures where id = p_id for update;
  if not found or v_f.numero is null then
    raise exception 'Seule une facture validée s''archive' using errcode = '22023';
  end if;
  if p_chemin is distinct from 'factures/' || v_f.numero || '.pdf' or p_empreinte !~ '^[0-9a-f]{64}$' then
    raise exception 'Chemin ou empreinte inattendus' using errcode = '22023';
  end if;
  if v_f.pdf_chemin is not null then
    if v_f.pdf_chemin = p_chemin and v_f.pdf_empreinte = p_empreinte then
      return;
    end if;
    raise exception 'Le PDF de cette facture est déjà archivé' using errcode = 'BT005';
  end if;
  update public.factures set pdf_chemin = p_chemin, pdf_empreinte = p_empreinte where id = p_id;
end $$;

-- Envoyer (mail depuis l'asso, dépôt sur Chorus Pro, ou autre), puis noter le paiement.
create function public.exiger_suite_facture(p_id uuid, p_statuts public.statut_facture[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_f record;
begin
  select dossier, statut into v_f from public.factures where id = p_id;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_f.dossier);
  if not (v_f.statut = any (p_statuts)) then
    raise exception 'Pas possible à cette étape de la facture' using errcode = 'BT006';
  end if;
end $$;
revoke all on function public.exiger_suite_facture(uuid, public.statut_facture[]) from public, anon, authenticated;

create function public.exiger_envoi_facture(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_suite_facture(p_id, array['validee', 'envoyee']::public.statut_facture[]);
end $$;

create function public.marquer_facture_envoyee(p_id uuid, p_par text, p_a text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_envoi_facture(p_id);
  if p_par not in ('mail', 'chorus', 'autre') then
    raise exception 'Envoi inconnu' using errcode = '22023';
  end if;
  update public.factures set statut = 'envoyee', envoyee_le = now(), envoyee_par = p_par,
    envoyee_a = nullif(left(btrim(coalesce(p_a, '')), 300), '')
  where id = p_id;
end $$;

create function public.marquer_facture_payee(p_id uuid, p_le date, p_paiement text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_f record;
  v_m record;
begin
  perform public.exiger_suite_facture(p_id, array['validee', 'envoyee']::public.statut_facture[]);
  if p_le is null or p_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Date de paiement attendue (aujourd''hui au plus tard)' using errcode = '22023';
  end if;
  update public.factures set statut = 'payee', payee_le = p_le, paiement = nullif(left(btrim(coalesce(p_paiement, '')), 200), '')
  where id = p_id returning dossier, numero, total into v_f;
  update public.dossiers set etape = 'paye', etape_le = now() where id = v_f.dossier and etape = 'facture';
  for v_m in select id from public.membres where actif and role <> 'formateur' loop
    perform public.notifier(v_m.id, 'dossiers', 'Facture payée', v_f.numero || ' · ' || coalesce(to_char(v_f.total, 'FM999G999D00'), '') || ' €', '/factures/' || p_id);
  end loop;
end $$;

revoke all on function
  public.creer_facture(uuid), public.enregistrer_facture(uuid, text, date, date, text, text, text, jsonb), public.supprimer_facture(uuid),
  public.donner_avis_facture(uuid), public.retirer_avis_facture(uuid), public.archiver_pdf_facture(uuid, text, text),
  public.exiger_envoi_facture(uuid), public.marquer_facture_envoyee(uuid, text, text), public.marquer_facture_payee(uuid, date, text)
from public, anon;
grant execute on function
  public.creer_facture(uuid), public.enregistrer_facture(uuid, text, date, date, text, text, text, jsonb), public.supprimer_facture(uuid),
  public.donner_avis_facture(uuid), public.retirer_avis_facture(uuid), public.archiver_pdf_facture(uuid, text, text),
  public.exiger_envoi_facture(uuid), public.marquer_facture_envoyee(uuid, text, text), public.marquer_facture_payee(uuid, date, text)
to authenticated;

-- Le tiroir des pièces accepte aussi le PDF d'une facture validée, à son nom, une fois.
drop policy "Le bureau range le PDF d'un devis validé" on storage.objects;
create policy "Le bureau range le PDF d'une pièce validée" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'pieces' and (select public.est_du_bureau())
    and (
      exists (select 1 from public.devis d where d.numero is not null and d.pdf_chemin is null and name = 'devis/' || d.numero || '.pdf')
      or exists (select 1 from public.factures f where f.numero is not null and f.pdf_chemin is null and name = 'factures/' || f.numero || '.pdf')
    )
  );

-- La recherche trouve aussi les factures, par numéro, client ou objet.
create or replace function public.rechercher(p_q text) returns table (
  sorte text, id uuid, titre text, extrait text, lien text, le timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with mots as (
    select coalesce(array_agg('%' || m || '%'), '{}') as motifs
    from (
      select regexp_replace(m, '[%_\\]', '', 'g') as m
      from regexp_split_to_table(public.sans_accent(left(btrim(p_q), 80)), '\s+') as m
      limit 6
    ) as t
    where char_length(m) >= 2
  )
  (select 'dossier', d.id, coalesce(c.nom || ' · ', '') || d.titre, d.note, '/dossiers/' || d.id, d.maj_le
   from public.dossiers d left join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(d.titre || ' ' || coalesce(c.nom, '') || ' ' || coalesce(c.service, '') || ' ' || coalesce(d.note, '')) like all (mots.motifs)
   order by (d.clos_le is not null), d.maj_le desc limit 6)
  union all
  (select 'devis', v.id, coalesce(v.numero, 'Devis en brouillon') || ' · ' || c.nom, v.objet, '/devis/' || v.id, v.maj_le
   from public.devis v join public.dossiers d on d.id = v.dossier join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(coalesce(v.numero, '') || ' ' || v.objet || ' ' || c.nom) like all (mots.motifs)
   order by v.maj_le desc limit 4)
  union all
  (select 'facture', f.id, coalesce(f.numero, 'Facture en brouillon') || ' · ' || c.nom, f.objet, '/factures/' || f.id, f.maj_le
   from public.factures f join public.dossiers d on d.id = f.dossier join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(coalesce(f.numero, '') || ' ' || f.objet || ' ' || c.nom) like all (mots.motifs)
   order by f.maj_le desc limit 4)
  union all
  (select 'client', c.id, c.nom, nullif(concat_ws(' · ', c.service, c.ville), ''), '/clients/' || c.id, c.maj_le
   from public.clients c, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(c.nom || ' ' || coalesce(c.service, '') || ' ' || coalesce(c.ville, '')) like all (mots.motifs)
   order by c.nom limit 4)
  union all
  (select 'tache', t.id, t.titre, t.note, '/taches/' || t.id, coalesce(t.echeance::timestamptz, t.maj_le)
   from public.taches t, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(t.titre || ' ' || coalesce(t.note, '')) like all (mots.motifs)
   order by (t.etat = 'fini'), t.maj_le desc limit 6)
  union all
  (select 'evenement', e.id, e.titre, e.lieu, '/agenda/' || e.id, e.jour::timestamptz
   from public.evenements e, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(e.titre || ' ' || coalesce(e.lieu, '') || ' ' || coalesce(e.note, '')) like all (mots.motifs)
   order by (e.annule_le is not null), abs(e.jour - current_date) limit 6)
  union all
  (select 'message', m.id, f.titre, m.texte, '/messages/' || f.id, m.cree_le
   from public.messages m join public.fils f on f.id = m.fil, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(m.texte) like all (mots.motifs)
   order by m.cree_le desc limit 6)
  union all
  (select 'discussion', f.id, f.titre, null, '/messages/' || f.id, f.dernier_message_le
   from public.fils f, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(f.titre) like all (mots.motifs)
   order by f.dernier_message_le desc limit 4)
  union all
  (select 'membre', mb.id, mb.prenom || ' ' || mb.nom, null, '/membres', mb.maj_le
   from public.membres mb, mots
   where cardinality(mots.motifs) > 0 and mb.actif and public.sans_accent(mb.prenom || ' ' || mb.nom) like all (mots.motifs)
   order by mb.prenom limit 4)
$$;
