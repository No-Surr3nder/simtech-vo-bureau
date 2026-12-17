-- Comptabilité, partie 1 : la base. Une vraie comptabilité en partie double, tenue toute seule :
-- chaque facture validée, avoir validé, paiement reçu et frais remboursé passe ses écritures,
-- numérotées sans trou par exercice (année civile) et jamais modifiées (une erreur se corrige par
-- une contre-passation). Le plan de comptes reprend celui des associations (à faire valider par le
-- comptable) ; le bureau le lit, personne ne l'écrit en direct.

-- Le plan de comptes.
create table public.comptes (
  numero text primary key check (numero ~ '^[1-7][0-9]{1,9}$'),
  libelle text not null check (char_length(btrim(libelle)) between 1 and 120),
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.comptes is 'Plan de comptes (associations). Classes 1 à 7.';

insert into public.comptes (numero, libelle) values
  ('102', 'Fonds propres sans droit de reprise'),
  ('110', 'Report à nouveau (solde créditeur)'),
  ('119', 'Report à nouveau (solde débiteur)'),
  ('120', 'Résultat de l''exercice (excédent)'),
  ('129', 'Résultat de l''exercice (déficit)'),
  ('401', 'Fournisseurs'),
  ('411', 'Clients'),
  ('467', 'Autres comptes débiteurs ou créditeurs'),
  ('512', 'Banque'),
  ('530', 'Caisse'),
  ('580', 'Virements internes'),
  ('6061', 'Fournitures non stockables'),
  ('6063', 'Fournitures d''entretien et de petit équipement'),
  ('6064', 'Fournitures administratives'),
  ('613', 'Locations'),
  ('615', 'Entretien et réparations'),
  ('616', 'Primes d''assurance'),
  ('6226', 'Honoraires'),
  ('623', 'Publicité, publications, relations publiques'),
  ('6251', 'Voyages et déplacements'),
  ('6256', 'Missions'),
  ('6257', 'Réceptions'),
  ('626', 'Frais postaux et de télécommunications'),
  ('627', 'Services bancaires et assimilés'),
  ('628', 'Divers'),
  ('651', 'Redevances pour logiciels et licences'),
  ('706', 'Prestations de services'),
  ('707', 'Ventes de marchandises'),
  ('740', 'Subventions d''exploitation'),
  ('7541', 'Dons manuels'),
  ('756', 'Cotisations'),
  ('758', 'Produits divers de gestion courante'),
  ('768', 'Autres produits financiers');

-- Le compte de chaque catégorie (frais des membres, plus tard les dépenses).
create table public.comptes_par_categorie (
  domaine text not null check (domaine in ('frais', 'depense')),
  categorie text not null check (char_length(categorie) between 1 and 40),
  compte text not null references public.comptes (numero),
  primary key (domaine, categorie)
);
insert into public.comptes_par_categorie (domaine, categorie, compte) values
  ('frais', 'carburant', '6251'), ('frais', 'peage', '6251'), ('frais', 'transport', '6251'),
  ('frais', 'repas', '6256'), ('frais', 'hebergement', '6256'), ('frais', 'autre', '628');

create table public.journaux (
  code text primary key check (code ~ '^[A-Z]{2,4}$'),
  libelle text not null check (char_length(btrim(libelle)) between 1 and 60)
);
insert into public.journaux (code, libelle) values
  ('VE', 'Ventes'), ('AC', 'Achats'), ('BQ', 'Banque'), ('OD', 'Opérations diverses'), ('AN', 'À nouveaux');

-- Les exercices : l'année civile. Le compteur des écritures vit ici (verrouillé à chaque écriture : jamais de trou).
create table public.exercices (
  annee smallint primary key check (annee between 2020 and 2100),
  debut date not null,
  fin date not null,
  clos_le timestamptz,
  clos_par uuid references public.membres (id),
  dernier_numero integer not null default 0 check (dernier_numero >= 0),
  check (fin > debut)
);
comment on table public.exercices is 'Exercices comptables (année civile). Un exercice clos ne reçoit plus d''écriture.';

create table public.ecritures (
  id uuid primary key default gen_random_uuid(),
  exercice smallint not null references public.exercices (annee),
  numero integer not null check (numero >= 1),
  journal text not null references public.journaux (code),
  le date not null,
  libelle text not null check (char_length(btrim(libelle)) between 1 and 200),
  piece_ref text check (piece_ref is null or char_length(piece_ref) <= 40),
  piece_le date,
  source text not null check (source in ('facture', 'avoir', 'paiement', 'frais', 'depense', 'reglement', 'manuelle', 'a_nouveau', 'contrepassation')),
  source_id uuid,
  -- Une contre-passation annule une écriture ; l'écriture annulée garde le lien vers elle.
  annule uuid references public.ecritures (id),
  annulee_par uuid references public.ecritures (id),
  cree_par uuid references public.membres (id),
  cree_le timestamptz not null default now(),
  unique (exercice, numero)
);
comment on table public.ecritures is 'Écritures comptables, numérotées sans trou par exercice. Jamais modifiées ni supprimées : on contre-passe.';
-- Une seule écriture vivante par événement (une facture, un paiement, un frais…).
create unique index ecritures_source_vivante on public.ecritures (source, source_id)
  where source_id is not null and annulee_par is null and source <> 'contrepassation';
create index ecritures_exercice_le_idx on public.ecritures (exercice, le, numero);
create index ecritures_annule_idx on public.ecritures (annule);
create index ecritures_annulee_par_idx on public.ecritures (annulee_par);
create index ecritures_cree_par_idx on public.ecritures (cree_par);
create index ecritures_journal_idx on public.ecritures (journal);

create table public.lignes_ecriture (
  id uuid primary key default gen_random_uuid(),
  ecriture uuid not null references public.ecritures (id),
  ordre smallint not null check (ordre >= 1),
  compte text not null references public.comptes (numero),
  -- Le tiers (compte auxiliaire) : un client, un membre, un fournisseur.
  tiers uuid,
  tiers_libelle text check (tiers_libelle is null or char_length(tiers_libelle) <= 120),
  libelle text check (libelle is null or char_length(libelle) <= 200),
  debit numeric(12, 2) not null default 0 check (debit >= 0),
  credit numeric(12, 2) not null default 0 check (credit >= 0),
  lettre text check (lettre is null or lettre ~ '^[A-Z]{1,3}$'),
  lettre_le date,
  check ((debit > 0) <> (credit > 0)),
  unique (ecriture, ordre)
);
create index lignes_ecriture_compte_idx on public.lignes_ecriture (compte);
create index lignes_ecriture_tiers_idx on public.lignes_ecriture (tiers) where tiers is not null;
create index lignes_ecriture_lettre_idx on public.lignes_ecriture (compte, lettre) where lettre is not null;

create sequence public.lettres_seq;

-- Droits : le bureau lit, personne n'écrit en direct.
alter table public.comptes enable row level security;
alter table public.comptes_par_categorie enable row level security;
alter table public.journaux enable row level security;
alter table public.exercices enable row level security;
alter table public.ecritures enable row level security;
alter table public.lignes_ecriture enable row level security;
revoke all on public.comptes, public.comptes_par_categorie, public.journaux, public.exercices, public.ecritures, public.lignes_ecriture from anon, authenticated;
revoke all on sequence public.lettres_seq from anon, authenticated;
grant select on public.comptes, public.comptes_par_categorie, public.journaux, public.exercices, public.ecritures, public.lignes_ecriture to authenticated;
create policy "Le bureau voit le plan de comptes" on public.comptes for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les comptes des catégories" on public.comptes_par_categorie for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les journaux" on public.journaux for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les exercices" on public.exercices for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les écritures" on public.ecritures for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les lignes d'écriture" on public.lignes_ecriture for select to authenticated using ((select public.est_du_bureau()));

-- Journal d'audit sur ce qui se règle ; les écritures, numérotées et jamais modifiées, sont leur propre trace.
create trigger comptes_maj_le before update on public.comptes for each row execute function public.toucher_maj_le();
create trigger comptes_journal after insert or update or delete on public.comptes for each row execute function public.journaliser();
create trigger comptes_par_categorie_journal after insert or update or delete on public.comptes_par_categorie for each row execute function public.journaliser();
-- Sur les exercices, seule la clôture est notée (le compteur des écritures bouge à chaque écriture).
create trigger exercices_journal after update of clos_le on public.exercices for each row
  when (old.clos_le is distinct from new.clos_le) execute function public.journaliser();

-- Une écriture ne se modifie jamais. Seuls changent : le lien vers sa contre-passation (une fois), le lettrage des lignes.
create function public.figer_ecriture() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Une écriture ne se supprime pas : on la contre-passe' using errcode = 'BT010';
  end if;
  if tg_table_name = 'ecritures' then
    if old.annulee_par is not null or new.annulee_par is null
       or (to_jsonb(new) - 'annulee_par') is distinct from (to_jsonb(old) - 'annulee_par') then
      raise exception 'Une écriture ne se modifie pas : on la contre-passe' using errcode = 'BT010';
    end if;
  else
    if (to_jsonb(new) - 'lettre' - 'lettre_le') is distinct from (to_jsonb(old) - 'lettre' - 'lettre_le') then
      raise exception 'Une ligne d''écriture ne se modifie pas : on la contre-passe' using errcode = 'BT010';
    end if;
  end if;
  return new;
end $$;
create trigger ecritures_figees before update or delete on public.ecritures for each row execute function public.figer_ecriture();
create trigger lignes_ecriture_figees before update or delete on public.lignes_ecriture for each row execute function public.figer_ecriture();

-- Toute écriture est équilibrée (débit = crédit, deux lignes au moins), vérifié à la fin de la transaction.
create function public.verifier_equilibre() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := case when tg_table_name = 'ecritures' then new.id else new.ecriture end;
  v_n integer;
  v_d numeric;
  v_c numeric;
begin
  select count(*), coalesce(sum(debit), 0), coalesce(sum(credit), 0) into v_n, v_d, v_c
  from public.lignes_ecriture where ecriture = v_id;
  if v_n < 2 or v_d <> v_c or v_d = 0 then
    raise exception 'Écriture déséquilibrée (débit %, crédit %)', v_d, v_c using errcode = 'BT011';
  end if;
  return null;
end $$;
create constraint trigger ecritures_equilibre after insert on public.ecritures
  deferrable initially deferred for each row execute function public.verifier_equilibre();
create constraint trigger lignes_ecriture_equilibre after insert on public.lignes_ecriture
  deferrable initially deferred for each row execute function public.verifier_equilibre();

-- L'exercice qui reçoit une écriture datée p_le : celui de son année, ou le premier ouvert après (au 1er janvier).
create function public.exercice_ouvert(p_le date, out annee smallint, out le date)
language plpgsql security definer set search_path = '' as $$
declare
  v_annee smallint := extract(year from p_le)::smallint;
  v_clos timestamptz;
begin
  le := p_le;
  loop
    insert into public.exercices (annee, debut, fin) values (v_annee, make_date(v_annee, 1, 1), make_date(v_annee, 12, 31))
    on conflict do nothing;
    select e.clos_le into v_clos from public.exercices e where e.annee = v_annee;
    exit when v_clos is null;
    v_annee := v_annee + 1;
    le := make_date(v_annee, 1, 1);
  end loop;
  annee := v_annee;
end $$;

-- Passe une écriture équilibrée. p_lignes : [{compte, debit, credit, tiers, tiers_libelle, libelle}].
create function public.passer_ecriture(p_journal text, p_le date, p_libelle text, p_piece_ref text, p_piece_le date,
                                       p_source text, p_source_id uuid, p_lignes jsonb, p_annule uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ex record;
  v_numero integer;
  v_id uuid;
  v_ligne jsonb;
  v_ordre smallint := 0;
begin
  select * into v_ex from public.exercice_ouvert(p_le);
  update public.exercices set dernier_numero = dernier_numero + 1 where annee = v_ex.annee returning dernier_numero into v_numero;
  insert into public.ecritures (exercice, numero, journal, le, libelle, piece_ref, piece_le, source, source_id, annule, cree_par)
  values (v_ex.annee, v_numero, p_journal, v_ex.le, left(btrim(p_libelle), 200), p_piece_ref, p_piece_le, p_source, p_source_id, p_annule,
          public.membre_courant_id())
  returning id into v_id;
  for v_ligne in select value from jsonb_array_elements(p_lignes) loop
    v_ordre := v_ordre + 1;
    insert into public.lignes_ecriture (ecriture, ordre, compte, tiers, tiers_libelle, libelle, debit, credit)
    values (v_id, v_ordre, v_ligne ->> 'compte', (v_ligne ->> 'tiers')::uuid, left(v_ligne ->> 'tiers_libelle', 120),
            left(v_ligne ->> 'libelle', 200), round(coalesce((v_ligne ->> 'debit')::numeric, 0), 2), round(coalesce((v_ligne ->> 'credit')::numeric, 0), 2));
  end loop;
  return v_id;
end $$;

-- Annule une écriture par son inverse (débit et crédit échangés), datée p_le.
create function public.contrepasser(p_ecriture uuid, p_le date, p_libelle text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_e public.ecritures;
  v_id uuid;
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
  return v_id;
end $$;

-- Le lettrage : A, B… Z, AA… (un code par rapprochement, jamais réutilisé).
create function public.code_lettre(p_n bigint) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_n bigint := p_n;
  v_code text := '';
begin
  while v_n > 0 loop
    v_code := chr(65 + ((v_n - 1) % 26)::integer) || v_code;
    v_n := (v_n - 1) / 26;
  end loop;
  return v_code;
end $$;

-- Lettre des lignes d'un même compte et d'un même tiers dont les débits égalent les crédits.
create function public.lettrer(p_lignes uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_code text;
begin
  select count(*) as n, count(distinct compte) as comptes, count(distinct coalesce(tiers::text, '-')) as tiers,
         sum(debit) as d, sum(credit) as c, count(lettre) as deja, max(e.le) as le
  into v_r
  from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture where l.id = any (p_lignes);
  if v_r.n < 2 or v_r.comptes <> 1 or v_r.tiers <> 1 or v_r.d <> v_r.c or v_r.deja > 0 then
    return null;
  end if;
  v_code := public.code_lettre(nextval('public.lettres_seq'));
  if char_length(v_code) > 3 then
    return null;
  end if;
  update public.lignes_ecriture set lettre = v_code, lettre_le = v_r.le where id = any (p_lignes);
  return v_code;
end $$;

-- La ligne « client » (411) vivante d'un événement.
create function public.ligne_client(p_source text, p_source_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.id from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
  where e.source = p_source and e.source_id = p_source_id and e.annulee_par is null and l.compte = '411'
  order by l.ordre limit 1
$$;

-- Les écritures de chaque événement. Chaque fonction lit la pièce et ne passe rien si l'écriture existe déjà :
-- les déclencheurs et la reprise s'en servent, sans risque de doublon.
create function public.ecrire_vente(p_facture uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_f record;
  v_nom text;
begin
  select f.*, d.client as client_id into v_f from public.factures f join public.dossiers d on d.id = f.dossier where f.id = p_facture;
  if v_f.numero is null or coalesce(v_f.total, 0) <= 0
     or exists (select 1 from public.ecritures where source = 'facture' and source_id = p_facture and annulee_par is null) then
    return null;
  end if;
  v_nom := coalesce(v_f.client ->> 'nom', '[à compléter]');
  return public.passer_ecriture('VE', v_f.emis_le, 'Facture ' || v_f.numero || ' · ' || v_nom, v_f.numero, v_f.emis_le, 'facture', p_facture,
    jsonb_build_array(
      jsonb_build_object('compte', '411', 'debit', v_f.total, 'tiers', v_f.client_id, 'tiers_libelle', v_nom, 'libelle', v_f.objet),
      jsonb_build_object('compte', '706', 'credit', v_f.total, 'libelle', v_f.objet)));
end $$;

create function public.ecrire_paiement(p_facture uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_f record;
  v_nom text;
  v_id uuid;
begin
  select f.*, d.client as client_id into v_f from public.factures f join public.dossiers d on d.id = f.dossier where f.id = p_facture;
  if v_f.numero is null or v_f.payee_le is null or coalesce(v_f.total, 0) <= 0
     or exists (select 1 from public.ecritures where source = 'paiement' and source_id = p_facture and annulee_par is null) then
    return null;
  end if;
  v_nom := coalesce(v_f.client ->> 'nom', '[à compléter]');
  v_id := public.passer_ecriture('BQ', v_f.payee_le,
    'Paiement ' || v_f.numero || ' · ' || v_nom || coalesce(' (' || v_f.paiement || ')', ''), v_f.numero, v_f.emis_le, 'paiement', p_facture,
    jsonb_build_array(
      jsonb_build_object('compte', '512', 'debit', v_f.total, 'libelle', 'Paiement ' || v_f.numero),
      jsonb_build_object('compte', '411', 'credit', v_f.total, 'tiers', v_f.client_id, 'tiers_libelle', v_nom, 'libelle', 'Paiement ' || v_f.numero)));
  perform public.lettrer(array[public.ligne_client('facture', p_facture), public.ligne_client('paiement', p_facture)]);
  return v_id;
end $$;

create function public.ecrire_avoir(p_avoir uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_a record;
  v_nom text;
  v_id uuid;
begin
  select a.*, f.numero as facture_numero, d.client as client_id into v_a
  from public.avoirs a join public.factures f on f.id = a.facture join public.dossiers d on d.id = f.dossier where a.id = p_avoir;
  if v_a.numero is null or v_a.total <= 0
     or exists (select 1 from public.ecritures where source = 'avoir' and source_id = p_avoir and annulee_par is null) then
    return null;
  end if;
  v_nom := coalesce(v_a.client ->> 'nom', '[à compléter]');
  v_id := public.passer_ecriture('VE', v_a.emis_le, 'Avoir ' || v_a.numero || ' · annule ' || v_a.facture_numero || ' · ' || v_nom,
    v_a.numero, v_a.emis_le, 'avoir', p_avoir,
    jsonb_build_array(
      jsonb_build_object('compte', '706', 'debit', v_a.total, 'libelle', 'Annule ' || v_a.facture_numero),
      jsonb_build_object('compte', '411', 'credit', v_a.total, 'tiers', v_a.client_id, 'tiers_libelle', v_nom, 'libelle', 'Avoir ' || v_a.numero)));
  -- Si la facture n'était pas payée, l'avoir la solde ; payée, le client garde un crédit (à rembourser).
  perform public.lettrer(array[public.ligne_client('facture', v_a.facture), public.ligne_client('avoir', p_avoir)]);
  return v_id;
end $$;

create function public.ecrire_frais(p_frais uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_compte text;
  v_libelle text;
begin
  select r.*, m.prenom || ' ' || m.nom as qui into v_r from public.frais r join public.membres m on m.id = r.membre where r.id = p_frais;
  if v_r.etat is distinct from 'rembourse' or v_r.rembourse_le is null
     or exists (select 1 from public.ecritures where source = 'frais' and source_id = p_frais and annulee_par is null) then
    return null;
  end if;
  select compte into v_compte from public.comptes_par_categorie where domaine = 'frais' and categorie = v_r.categorie::text;
  v_libelle := 'Frais remboursés · ' || v_r.qui || ' · ' || public.libelle_frais(v_r.montant, v_r.categorie);
  return public.passer_ecriture('BQ', v_r.rembourse_le, v_libelle, null, v_r.le, 'frais', p_frais,
    jsonb_build_array(
      jsonb_build_object('compte', coalesce(v_compte, '628'), 'debit', v_r.montant, 'tiers', v_r.membre, 'tiers_libelle', v_r.qui, 'libelle', v_libelle),
      jsonb_build_object('compte', '512', 'credit', v_r.montant, 'libelle', v_libelle)));
end $$;

-- Les déclencheurs : la vente à la validation d'une facture, son paiement quand il est noté, l'avoir à sa validation,
-- le frais à son remboursement (et sa contre-passation si le remboursement est rouvert).
create function public.compta_facture() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.numero is null and new.numero is not null then
    perform public.ecrire_vente(new.id);
  end if;
  if old.payee_le is null and new.payee_le is not null then
    perform public.ecrire_paiement(new.id);
  end if;
  return null;
end $$;
create trigger factures_compta after update on public.factures for each row execute function public.compta_facture();

create function public.compta_avoir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.numero is null and new.numero is not null then
    perform public.ecrire_avoir(new.id);
  end if;
  return null;
end $$;
create trigger avoirs_compta after update on public.avoirs for each row execute function public.compta_avoir();

create function public.compta_frais() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_vivante uuid;
begin
  if old.etat is distinct from 'rembourse' and new.etat = 'rembourse' then
    perform public.ecrire_frais(new.id);
  elsif old.etat = 'rembourse' and new.etat is distinct from 'rembourse' then
    select id into v_vivante from public.ecritures where source = 'frais' and source_id = new.id and annulee_par is null;
    if v_vivante is not null then
      perform public.contrepasser(v_vivante, (now() at time zone 'Europe/Paris')::date,
                                  'Remboursement annulé · ' || public.libelle_frais(old.montant, old.categorie));
    end if;
  end if;
  return null;
end $$;
create trigger frais_compta after update on public.frais for each row execute function public.compta_frais();

revoke all on function public.figer_ecriture(), public.verifier_equilibre(), public.exercice_ouvert(date),
  public.passer_ecriture(text, date, text, text, date, text, uuid, jsonb, uuid), public.contrepasser(uuid, date, text),
  public.code_lettre(bigint), public.lettrer(uuid[]), public.ligne_client(text, uuid),
  public.ecrire_vente(uuid), public.ecrire_paiement(uuid), public.ecrire_avoir(uuid), public.ecrire_frais(uuid),
  public.compta_facture(), public.compta_avoir(), public.compta_frais()
from public, anon, authenticated;

-- Reprise de ce qui existe déjà, dans l'ordre des dates (rien au moment de cette migration, mais elle reste juste).
do $$
declare
  v record;
begin
  for v in
    select * from (
      select 'vente' as quoi, f.id, f.emis_le as le, 1 as rang, f.numero as ref from public.factures f where f.numero is not null
      union all
      select 'avoir', a.id, a.emis_le, 2, a.numero from public.avoirs a where a.numero is not null
      union all
      select 'paiement', f.id, f.payee_le, 3, f.numero from public.factures f where f.payee_le is not null and f.numero is not null
      union all
      select 'frais', r.id, r.rembourse_le, 4, null from public.frais r where r.etat = 'rembourse'
    ) t order by le, rang, ref
  loop
    case v.quoi
      when 'vente' then perform public.ecrire_vente(v.id);
      when 'avoir' then perform public.ecrire_avoir(v.id);
      when 'paiement' then perform public.ecrire_paiement(v.id);
      else perform public.ecrire_frais(v.id);
    end case;
  end loop;
end $$;
