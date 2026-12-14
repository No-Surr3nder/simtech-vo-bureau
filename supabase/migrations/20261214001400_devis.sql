-- Étape 3 : les devis. Le catalogue voté par le bureau, l'identité de l'asso et la décharge
-- (dans « reglages »), et les devis en brouillon avec leurs lignes. Un prix ne s'invente pas :
-- il vient du catalogue (si la VO est en place chez le client) ou d'une saisie explicite ;
-- sinon il reste vide et le devis reste en brouillon.

create type public.unite_prestation as enum ('stagiaire_jour', 'seance', 'session', 'nuit_formateur', 'an', 'jour', 'forfait');

create table public.prestations (
  id uuid not null unique default gen_random_uuid(),
  code text primary key check (code ~ '^[A-Z0-9-]{2,30}$'),
  libelle text not null check (char_length(btrim(libelle)) between 1 and 200),
  unite public.unite_prestation not null,
  prix numeric(10, 2) check (prix is null or prix >= 0),
  conditions text check (conditions is null or char_length(conditions) <= 600),
  vote_le date,
  ordre smallint not null default 100,
  actif boolean not null default true,
  maj_le timestamptz not null default now()
);
comment on table public.prestations is 'Le catalogue voté par le bureau. prix vide : pas encore voté. Bureau seulement (jamais les formateurs).';

alter table public.prestations enable row level security;
revoke all on public.prestations from anon, authenticated;
grant select on public.prestations to authenticated;
create policy "Le bureau lit le catalogue" on public.prestations for select to authenticated using ((select public.est_du_bureau()));
create trigger prestations_maj_le before update on public.prestations for each row execute function public.toucher_maj_le();
create trigger prestations_journal after insert or update or delete on public.prestations for each row execute function public.journaliser();

-- Tarifs votés le 07/12/2026 (réunion du bureau, à l'unanimité ; association/tarifs.json).
insert into public.prestations (code, libelle, unite, prix, conditions, vote_le, ordre) values
  ('FORM-CA', 'Formation chef d''agrès ventilation opérationnelle (3 jours, FOAD préalable)', 'stagiaire_jour', 250, '6 stagiaires minimum, 12 maximum (2 formateurs pour 6 stagiaires, 3 pour 12).', '2026-12-07', 10),
  ('FORM-FORMATEUR', 'Formation de formateur ventilation opérationnelle (4 jours, FOAD préalable)', 'stagiaire_jour', 350, '8 stagiaires maximum (environ 4 formateurs). Prérequis : INC, ARI, ACCPRO ; photo du diplôme au dossier.', '2026-12-07', 20),
  ('INFO-VENTIL-DJ', 'Information ventilation, demi-journée sans démonstration (3 h 30)', 'seance', 200, 'Public : cadres, CODIS.', '2026-12-07', 30),
  ('INFO-VENTIL-J', 'Information ventilation, journée avec démonstration', 'seance', 400, 'Public : cadres, CODIS.', '2026-12-07', 40),
  ('DEPL-Z1', 'Déplacement des formateurs, zone 1 (moins de 50 km de Melun, aller)', 'session', 0, 'Compris. Forfait aller-retour par session, pour toute l''équipe de formateurs.', '2026-12-07', 50),
  ('DEPL-Z2', 'Déplacement des formateurs, zone 2 (50 à 150 km de Melun, aller)', 'session', 150, 'Forfait aller-retour par session, pour toute l''équipe de formateurs.', '2026-12-07', 51),
  ('DEPL-Z3', 'Déplacement des formateurs, zone 3 (150 à 350 km de Melun, aller)', 'session', 350, 'Forfait aller-retour par session, pour toute l''équipe de formateurs.', '2026-12-07', 52),
  ('DEPL-Z4', 'Déplacement des formateurs, zone 4 (plus de 350 km de Melun, aller)', 'session', 450, 'Train ou avion. Forfait aller-retour par session, pour toute l''équipe de formateurs.', '2026-12-07', 53),
  ('HEBERG', 'Nuitée d''un formateur', 'nuit_formateur', 110, 'Seulement si le SDIS ne loge pas les formateurs. Le repas de midi se prend au SDIS avec les stagiaires.', '2026-12-07', 60),
  ('SIMFLOW-AN', 'Licence SIMFLOW SDIS, un an', 'an', null, 'Non tranché au 07/12/2026 : option A (prix par an) ou option B (licence ferme puis abonnement annuel). Formation d''un jour obligatoire pour l''utilisation.', null, 70),
  ('FORM-SIMFLOW', 'Formation à l''utilisation de SIMFLOW (1 jour, obligatoire avec la licence)', 'jour', null, null, null, 71);

-- La décharge de responsabilité, annexe de chaque devis : son texte et son statut (projet ou validé).
insert into public.reglages (cle, valeur) values ('decharge', jsonb_build_object(
  'statut', 'projet', 'valide_le', null,
  'articles', jsonb_build_array(
    jsonb_build_array('Ce que comprend la formation', 'Les exercices de ventilation opérationnelle peuvent utiliser des ventilateurs (thermiques uniquement à l''extérieur), de la fumée froide d''exercice, non toxique, et la manœuvre des portes, fenêtres et trappes. Aucun feu réel ni produit inflammable n''est utilisé, sauf à la demande de la structure d''accueil.'),
    jsonb_build_array('Autorisation du site', 'La structure d''accueil déclare être propriétaire ou gestionnaire du site, ou avoir l''accord écrit de son propriétaire pour y accueillir les exercices. Elle en remet une copie à SimTech-VO si celle-ci la demande.'),
    jsonb_build_array('Effets normaux des exercices', 'La structure d''accueil reconnaît en avoir été informée : bruit, courants d''air, léger dépôt dû à la fumée froide, déclenchement de la détection incendie si elle n''a pas été neutralisée. Elle renonce à toute réclamation contre SimTech-VO, ses membres et les participants pour ces effets normaux.'),
    jsonb_build_array('Dangers du site', 'La structure d''accueil signale avant l''exercice les dangers qu''elle connaît (structure fragile, amiante, réseaux, produits stockés) et les zones interdites. Elle prévient ou fait neutraliser la détection incendie, l''alarme et la télésurveillance. SimTech-VO n''est pas responsable d''un dommage causé par un danger qui ne lui a pas été signalé.'),
    jsonb_build_array('Engagements de SimTech-VO', 'SimTech-VO encadre l''exercice, fait un briefing sécurité, respecte les zones interdites, rend les lieux dans l''état où elle les a trouvés et signale sans délai tout incident. À la demande de l''une ou l''autre partie, un état des lieux est fait ensemble avant et après les exercices.'),
    jsonb_build_array('Assurances', 'Chaque partie reste responsable des dommages qu''elle cause par sa faute et garde ses propres assurances. SimTech-VO est assurée en responsabilité civile auprès de {assureur}, contrat n° {police}. Les participants agents d''un service d''incendie et de secours restent couverts selon les règles de leur employeur.'),
    jsonb_build_array('Arrêt de l''exercice', 'Chacun peut faire arrêter l''exercice immédiatement en cas de danger pour les personnes ou le bâtiment.')
  ),
  'encadre', 'Cette décharge ne couvre ni la faute intentionnelle ou lourde, ni les dommages corporels : la loi ne permet pas d''y renoncer à l''avance.'
)) on conflict (cle) do nothing;

create type public.statut_devis as enum ('brouillon', 'premier_avis', 'valide', 'envoye', 'accepte', 'refuse', 'annule');

create table public.devis (
  id uuid primary key default gen_random_uuid(),
  dossier uuid not null references public.dossiers (id) on delete restrict,
  numero text unique check (numero is null or numero ~ '^D-[0-9]{4}-[0-9]{3,}$'),
  statut public.statut_devis not null default 'brouillon',
  objet text not null check (char_length(btrim(objet)) between 1 and 300),
  validite_jours smallint not null default 60 check (validite_jours between 15 and 365),
  annexe_decharge boolean not null default true,
  mentions text check (mentions is null or char_length(mentions) <= 1000),
  emis_le date,
  client jsonb,
  total numeric(12, 2),
  avis1_par uuid references public.membres (id),
  avis1_le timestamptz,
  avis2_par uuid references public.membres (id),
  avis2_le timestamptz,
  pdf_chemin text,
  pdf_empreinte text check (pdf_empreinte is null or pdf_empreinte ~ '^[0-9a-f]{64}$'),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.devis is 'Devis d''un dossier. Modifiable en brouillon ; figé (numéro, client, PDF) une fois validé par deux membres.';
create index devis_dossier_idx on public.devis (dossier);

create table public.devis_lignes (
  id uuid primary key default gen_random_uuid(),
  devis uuid not null references public.devis (id) on delete cascade,
  ordre smallint not null,
  code text references public.prestations (code),
  libelle text not null check (char_length(btrim(libelle)) between 1 and 200),
  detail text check (detail is null or char_length(detail) <= 300),
  unite public.unite_prestation not null default 'forfait',
  stagiaires smallint check (stagiaires is null or stagiaires between 1 and 99),
  jours smallint check (jours is null or jours between 1 and 30),
  quantite numeric(10, 2) not null check (quantite > 0 and quantite <= 9999),
  -- Prix saisi à la main (il prime sur le catalogue) ; sinon celui du catalogue, ou vide.
  prix_saisi boolean not null default false,
  prix numeric(10, 2) check (prix is null or prix >= 0),
  unique (devis, ordre)
);
create index devis_lignes_devis_idx on public.devis_lignes (devis, ordre);

alter table public.devis enable row level security;
alter table public.devis_lignes enable row level security;
revoke all on public.devis, public.devis_lignes from anon, authenticated;
grant select on public.devis, public.devis_lignes to authenticated;
create policy "Le bureau voit les devis" on public.devis for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les lignes des devis" on public.devis_lignes for select to authenticated using ((select public.est_du_bureau()));
create trigger devis_maj_le before update on public.devis for each row execute function public.toucher_maj_le();
create trigger devis_journal after insert or update or delete on public.devis for each row execute function public.journaliser();
create trigger devis_lignes_journal after insert or update or delete on public.devis_lignes for each row execute function public.journaliser();

-- Le responsable du dossier (ou un administrateur) prépare le devis.
create function public.exiger_auteur_devis(p_devis uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dossier uuid;
  v_statut public.statut_devis;
begin
  select dossier, statut into v_dossier, v_statut from public.devis where id = p_devis;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_dossier);
  if v_statut not in ('brouillon', 'premier_avis') then
    raise exception 'Un devis validé ne se modifie plus' using errcode = 'BT002';
  end if;
  return v_dossier;
end $$;
revoke all on function public.exiger_auteur_devis(uuid) from public, anon, authenticated;

create function public.creer_devis(p_dossier uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_d record;
begin
  perform public.exiger_responsable_dossier(p_dossier);
  select sorte, titre, etape, clos_le into v_d from public.dossiers where id = p_dossier;
  if v_d.sorte <> 'affaire' or v_d.clos_le is not null then
    raise exception 'Un devis se fait sur une affaire ouverte' using errcode = '22023';
  end if;
  insert into public.devis (dossier, objet, cree_par) values (p_dossier, v_d.titre, public.membre_courant_id()) returning id into v_id;
  if v_d.etape = 'demande' then
    update public.dossiers set etape = 'devis', etape_le = now() where id = p_dossier;
  end if;
  return v_id;
end $$;

-- Enregistre le brouillon en entier (en-tête et lignes). Les prix viennent du catalogue si la VO
-- est en place chez le client, sinon d'une saisie explicite ; changer un devis efface le premier avis.
create function public.enregistrer_devis(
  p_id uuid, p_objet text, p_validite_jours smallint, p_annexe_decharge boolean, p_mentions text, p_lignes jsonb
) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_dossier uuid := public.exiger_auteur_devis(p_id);
  v_vo boolean;
  v_ligne jsonb;
  v_ordre smallint := 0;
  v_presta record;
  v_unite public.unite_prestation;
  v_stagiaires smallint;
  v_jours smallint;
  v_quantite numeric;
  v_saisi boolean;
  v_prix numeric;
  v_total numeric := 0;
  v_complet boolean := true;
begin
  if jsonb_typeof(coalesce(p_lignes, '[]')) <> 'array' or jsonb_array_length(coalesce(p_lignes, '[]')) > 30 then
    raise exception 'Trente lignes au plus' using errcode = '22023';
  end if;
  select c.vo_en_place into v_vo from public.dossiers d join public.clients c on c.id = d.client where d.id = v_dossier;
  update public.devis set
    objet = btrim(p_objet), validite_jours = p_validite_jours, annexe_decharge = coalesce(p_annexe_decharge, true),
    mentions = nullif(btrim(coalesce(p_mentions, '')), ''), statut = 'brouillon', avis1_par = null, avis1_le = null
  where id = p_id;
  delete from public.devis_lignes where devis = p_id;
  for v_ligne in select * from jsonb_array_elements(coalesce(p_lignes, '[]')) loop
    v_ordre := v_ordre + 1;
    select * into v_presta from public.prestations where code = nullif(v_ligne ->> 'code', '') and actif;
    v_unite := coalesce(v_presta.unite, nullif(v_ligne ->> 'unite', '')::public.unite_prestation, 'forfait');
    v_stagiaires := nullif(v_ligne ->> 'stagiaires', '')::smallint;
    v_jours := nullif(v_ligne ->> 'jours', '')::smallint;
    v_quantite := case when v_unite = 'stagiaire_jour' and v_stagiaires is not null and v_jours is not null
                       then v_stagiaires * v_jours else coalesce(nullif(v_ligne ->> 'quantite', '')::numeric, 1) end;
    v_saisi := coalesce((v_ligne ->> 'prix_saisi')::boolean, false) or v_presta.code is null;
    v_prix := case when v_saisi then nullif(v_ligne ->> 'prix', '')::numeric
                   when v_vo is true then v_presta.prix
                   else null end;
    insert into public.devis_lignes (devis, ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix_saisi, prix)
    values (p_id, v_ordre, v_presta.code, coalesce(nullif(btrim(v_ligne ->> 'libelle'), ''), v_presta.libelle),
            nullif(btrim(coalesce(v_ligne ->> 'detail', '')), ''), v_unite,
            case when v_unite = 'stagiaire_jour' then v_stagiaires end, case when v_unite = 'stagiaire_jour' then v_jours end,
            v_quantite, v_saisi, v_prix);
    if v_prix is null then v_complet := false; else v_total := v_total + round(v_quantite * v_prix, 2); end if;
  end loop;
  update public.devis set total = case when v_complet and v_ordre > 0 then v_total end where id = p_id;
  return case when v_complet and v_ordre > 0 then v_total end;
end $$;

create function public.supprimer_devis(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_auteur_devis(p_id);
  delete from public.devis where id = p_id and numero is null;
end $$;

-- Réglages réservés aux administrateurs : prix du catalogue, identité de l'asso, décharge.
create function public.exiger_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
end $$;
revoke all on function public.exiger_admin() from public, anon, authenticated;

create function public.regler_prestation(p_code text, p_prix numeric, p_vote_le date, p_conditions text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  update public.prestations set prix = p_prix, vote_le = case when p_prix is null then null else p_vote_le end,
    conditions = nullif(btrim(coalesce(p_conditions, '')), '')
  where code = p_code;
  if not found then
    raise exception 'Prestation introuvable' using errcode = 'P0002';
  end if;
end $$;

create function public.regler_identite(p_valeur jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t constant text[] := array['nom', 'nom_legal', 'forme', 'rna', 'siret', 'email', 'telephone', 'site'];
  v jsonb := '{}'::jsonb;
  k text;
  c text;
begin
  perform public.exiger_admin();
  foreach k in array t loop
    v := v || jsonb_build_object(k, left(btrim(coalesce(p_valeur ->> k, '')), 200));
  end loop;
  v := v || jsonb_build_object(
    'siege', jsonb_build_object('adresse', left(btrim(coalesce(p_valeur #>> '{siege,adresse}', '')), 200),
                                'code_postal', left(btrim(coalesce(p_valeur #>> '{siege,code_postal}', '')), 10),
                                'ville', left(btrim(coalesce(p_valeur #>> '{siege,ville}', '')), 120)),
    'representant', jsonb_build_object('nom', left(btrim(coalesce(p_valeur #>> '{representant,nom}', '')), 120),
                                       'qualite', left(btrim(coalesce(p_valeur #>> '{representant,qualite}', '')), 80)),
    'tva', jsonb_build_object('assujettie', (p_valeur #>> '{tva,assujettie}')::boolean,
                              'numero', left(btrim(coalesce(p_valeur #>> '{tva,numero}', '')), 30),
                              'mention', left(btrim(coalesce(p_valeur #>> '{tva,mention}', '')), 300)),
    'assurance', jsonb_build_object('assureur', left(btrim(coalesce(p_valeur #>> '{assurance,assureur}', '')), 120),
                                    'police', left(btrim(coalesce(p_valeur #>> '{assurance,police}', '')), 60)),
    'banque', jsonb_build_object('titulaire', left(btrim(coalesce(p_valeur #>> '{banque,titulaire}', '')), 120),
                                 'iban', upper(regexp_replace(coalesce(p_valeur #>> '{banque,iban}', ''), '\s', '', 'g')),
                                 'bic', upper(btrim(coalesce(p_valeur #>> '{banque,bic}', '')))),
    'conditions_paiement', jsonb_build_object('delai_jours', coalesce((p_valeur #>> '{conditions_paiement,delai_jours}')::int, 30),
                                              'penalites', left(btrim(coalesce(p_valeur #>> '{conditions_paiement,penalites}', '')), 600))
  );
  c := v #>> '{banque,iban}';
  if c <> '' and c !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$' then
    raise exception 'IBAN mal formé' using errcode = '22023';
  end if;
  if v ->> 'siret' <> '' and regexp_replace(v ->> 'siret', '\s', '', 'g') !~ '^[0-9]{14}$' then
    raise exception 'SIRET mal formé' using errcode = '22023';
  end if;
  insert into public.reglages (cle, valeur) values ('identite', v)
  on conflict (cle) do update set valeur = excluded.valeur;
end $$;

create function public.regler_decharge(p_valide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  update public.reglages set valeur = valeur || jsonb_build_object(
    'statut', case when p_valide then 'validé' else 'projet' end,
    'valide_le', case when p_valide then to_char((now() at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') end)
  where cle = 'decharge';
end $$;

-- Corriger le texte : il repasse en projet (à revalider). Les devis déjà validés gardent leur PDF.
create function public.modifier_decharge(p_articles jsonb, p_encadre text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_article jsonb;
  v_articles jsonb := '[]'::jsonb;
begin
  perform public.exiger_admin();
  if jsonb_typeof(p_articles) <> 'array' or jsonb_array_length(p_articles) not between 1 and 12 then
    raise exception 'Entre 1 et 12 articles' using errcode = '22023';
  end if;
  for v_article in select * from jsonb_array_elements(p_articles) loop
    if char_length(btrim(coalesce(v_article ->> 0, ''))) not between 1 and 80 or char_length(btrim(coalesce(v_article ->> 1, ''))) not between 1 and 900 then
      raise exception 'Un article a un titre (80 caractères au plus) et un texte (900 au plus)' using errcode = '22023';
    end if;
    v_articles := v_articles || jsonb_build_array(jsonb_build_array(btrim(v_article ->> 0), btrim(v_article ->> 1)));
  end loop;
  update public.reglages set valeur = valeur || jsonb_build_object(
    'articles', v_articles, 'encadre', left(btrim(coalesce(p_encadre, '')), 400), 'statut', 'projet', 'valide_le', null)
  where cle = 'decharge';
end $$;

revoke all on function
  public.creer_devis(uuid), public.enregistrer_devis(uuid, text, smallint, boolean, text, jsonb), public.supprimer_devis(uuid),
  public.regler_prestation(text, numeric, date, text), public.regler_identite(jsonb), public.regler_decharge(boolean),
  public.modifier_decharge(jsonb, text)
from public, anon;
grant execute on function
  public.creer_devis(uuid), public.enregistrer_devis(uuid, text, smallint, boolean, text, jsonb), public.supprimer_devis(uuid),
  public.regler_prestation(text, numeric, date, text), public.regler_identite(jsonb), public.regler_decharge(boolean),
  public.modifier_decharge(jsonb, text)
to authenticated;
