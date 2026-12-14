-- Étape 3 : les dossiers et les clients.
-- Un dossier = une affaire, du premier mail au paiement (ou un projet du bureau, sans client).
-- Un responsable par dossier ; sans responsable, il est « à prendre ». Cinq étapes :
-- demande, devis, formation, facture, payé. Le bureau seul voit les clients et les dossiers.

create type public.sorte_dossier as enum ('affaire', 'projet');
create type public.etape_dossier as enum ('demande', 'devis', 'formation', 'facture', 'paye');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 1 and 160),
  service text check (service is null or char_length(service) <= 160),
  adresse text check (adresse is null or char_length(adresse) <= 300),
  code_postal text check (code_postal is null or code_postal ~ '^[0-9A-Z -]{2,10}$'),
  ville text check (ville is null or char_length(ville) <= 120),
  siret text check (siret is null or siret ~ '^[0-9]{14}$'),
  -- Personne publique (SDIS, collectivité) : factures déposées sur Chorus Pro.
  personne_publique boolean not null default true,
  -- La grille votée ne s'applique qu'aux SDIS qui ont déjà la VO en place ; null : on ne sait pas.
  vo_en_place boolean,
  note text check (note is null or char_length(note) <= 2000),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.clients is 'Clients de l''asso (SDIS, CIS, organismes). Bureau seulement.';

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  client uuid not null references public.clients (id) on delete cascade,
  prenom text check (prenom is null or char_length(prenom) <= 60),
  nom text not null check (char_length(btrim(nom)) between 1 and 80),
  fonction text check (fonction is null or char_length(fonction) <= 120),
  email text check (email is null or (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  telephone text check (telephone is null or telephone ~ '^[0-9 +().-]{6,30}$'),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.contacts is 'Les personnes à qui on écrit chez un client. Le strict nécessaire.';
create index contacts_client_idx on public.contacts (client);
create index contacts_email_idx on public.contacts (email) where email is not null;

create table public.dossiers (
  id uuid primary key default gen_random_uuid(),
  sorte public.sorte_dossier not null default 'affaire',
  titre text not null check (char_length(btrim(titre)) between 1 and 160),
  client uuid references public.clients (id),
  responsable uuid references public.membres (id),
  etape public.etape_dossier,
  etape_le timestamptz not null default now(),
  note text check (note is null or char_length(note) <= 4000),
  clos_le timestamptz,
  issue text check (issue is null or issue in ('termine', 'sans_suite')),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint dossiers_affaire check ((sorte = 'affaire') = (client is not null and etape is not null)),
  constraint dossiers_clos check ((clos_le is null) = (issue is null))
);
comment on table public.dossiers is 'Une affaire (client, étapes) ou un projet du bureau. responsable vide = à prendre.';
create index dossiers_ouverts_idx on public.dossiers (responsable) where clos_le is null;
create index dossiers_client_idx on public.dossiers (client);

create table public.dossiers_notes (
  id uuid primary key default gen_random_uuid(),
  dossier uuid not null references public.dossiers (id) on delete cascade,
  auteur uuid not null references public.membres (id),
  texte text not null check (char_length(btrim(texte)) between 1 and 2000),
  cree_le timestamptz not null default now()
);
create index dossiers_notes_idx on public.dossiers_notes (dossier, cree_le);

-- Les tâches et les événements (formations surtout) peuvent appartenir à un dossier.
alter table public.taches add column dossier uuid references public.dossiers (id) on delete set null;
alter table public.evenements add column dossier uuid references public.dossiers (id) on delete set null;
create index taches_dossier_idx on public.taches (dossier) where dossier is not null;
create index evenements_dossier_idx on public.evenements (dossier) where dossier is not null;

alter table public.clients enable row level security;
alter table public.contacts enable row level security;
alter table public.dossiers enable row level security;
alter table public.dossiers_notes enable row level security;
revoke all on public.clients, public.contacts, public.dossiers, public.dossiers_notes from anon, authenticated;
grant select on public.clients, public.contacts, public.dossiers, public.dossiers_notes to authenticated;
create policy "Le bureau voit les clients" on public.clients for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les contacts" on public.contacts for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les dossiers" on public.dossiers for select to authenticated using ((select public.est_du_bureau()));
create policy "Le bureau voit les notes des dossiers" on public.dossiers_notes for select to authenticated using ((select public.est_du_bureau()));

create trigger clients_maj_le before update on public.clients for each row execute function public.toucher_maj_le();
create trigger contacts_maj_le before update on public.contacts for each row execute function public.toucher_maj_le();
create trigger dossiers_maj_le before update on public.dossiers for each row execute function public.toucher_maj_le();
create trigger clients_journal after insert or update or delete on public.clients for each row execute function public.journaliser();
create trigger contacts_journal after insert or update or delete on public.contacts for each row execute function public.journaliser();
create trigger dossiers_journal after insert or update or delete on public.dossiers for each row execute function public.journaliser();
create trigger dossiers_notes_journal after insert or update or delete on public.dossiers_notes for each row execute function public.journaliser();

-- Le responsable (ou un administrateur) fait avancer, passe ou clôt son dossier.
create function public.exiger_responsable_dossier(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.dossiers d where d.id = p_id) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if not public.est_admin() and not exists (
    select 1 from public.dossiers d where d.id = p_id and d.responsable = public.membre_courant_id()
  ) then
    raise exception 'Seul le responsable du dossier peut faire ça' using errcode = '42501';
  end if;
end $$;
revoke all on function public.exiger_responsable_dossier(uuid) from public, anon, authenticated;

-- Clients et contacts : tout le bureau.
create function public.enregistrer_client(
  p_id uuid, p_nom text, p_service text, p_adresse text, p_code_postal text, p_ville text,
  p_siret text, p_personne_publique boolean, p_vo_en_place boolean, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_siret text := nullif(regexp_replace(coalesce(p_siret, ''), '\s', '', 'g'), '');
begin
  perform public.exiger_bureau();
  if v_id is null then
    insert into public.clients (nom, service, adresse, code_postal, ville, siret, personne_publique, vo_en_place, note, cree_par)
    values (btrim(p_nom), nullif(btrim(p_service), ''), nullif(btrim(p_adresse), ''), nullif(upper(btrim(p_code_postal)), ''),
            nullif(btrim(p_ville), ''), v_siret, coalesce(p_personne_publique, true), p_vo_en_place, nullif(btrim(p_note), ''),
            public.membre_courant_id())
    returning id into v_id;
  else
    update public.clients set
      nom = btrim(p_nom), service = nullif(btrim(p_service), ''), adresse = nullif(btrim(p_adresse), ''),
      code_postal = nullif(upper(btrim(p_code_postal)), ''), ville = nullif(btrim(p_ville), ''), siret = v_siret,
      personne_publique = coalesce(p_personne_publique, true), vo_en_place = p_vo_en_place, note = nullif(btrim(p_note), '')
    where id = v_id;
    if not found then
      raise exception 'Client introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;

create function public.enregistrer_contact(
  p_id uuid, p_client uuid, p_prenom text, p_nom text, p_fonction text, p_email text, p_telephone text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  perform public.exiger_bureau();
  if v_id is null then
    insert into public.contacts (client, prenom, nom, fonction, email, telephone)
    values (p_client, nullif(btrim(p_prenom), ''), btrim(p_nom), nullif(btrim(p_fonction), ''),
            nullif(lower(btrim(p_email)), ''), nullif(btrim(p_telephone), ''))
    returning id into v_id;
  else
    update public.contacts set
      prenom = nullif(btrim(p_prenom), ''), nom = btrim(p_nom), fonction = nullif(btrim(p_fonction), ''),
      email = nullif(lower(btrim(p_email)), ''), telephone = nullif(btrim(p_telephone), '')
    where id = v_id;
    if not found then
      raise exception 'Contact introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;

create function public.retirer_contact(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  delete from public.contacts where id = p_id;
end $$;

-- Dossiers.
create function public.creer_dossier(
  p_sorte public.sorte_dossier, p_titre text, p_client uuid, p_responsable uuid, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform public.exiger_bureau();
  perform public.exiger_membre_actif(p_responsable);
  if p_responsable is not null and exists (select 1 from public.membres where id = p_responsable and role = 'formateur') then
    raise exception 'Un dossier se confie à un membre du bureau' using errcode = '22023';
  end if;
  insert into public.dossiers (sorte, titre, client, responsable, etape, note, cree_par)
  values (p_sorte, btrim(p_titre), case when p_sorte = 'affaire' then p_client end, p_responsable,
          case when p_sorte = 'affaire' then 'demande'::public.etape_dossier end,
          nullif(btrim(p_note), ''), public.membre_courant_id())
  returning id into v_id;
  return v_id;
end $$;

create function public.modifier_dossier(p_id uuid, p_titre text, p_client uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.dossiers set
    titre = btrim(p_titre),
    client = case when sorte = 'affaire' then coalesce(p_client, client) end,
    note = nullif(btrim(p_note), '')
  where id = p_id;
  if not found then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
end $$;

-- « Je prends ce dossier » : seulement si personne ne l'a pris entre-temps.
create function public.prendre_dossier(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_responsable uuid;
begin
  perform public.exiger_bureau();
  select responsable into v_responsable from public.dossiers where id = p_id for update;
  if not found then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if v_responsable is not null and v_responsable <> v_moi then
    raise exception 'Déjà pris' using errcode = 'BT001';
  end if;
  update public.dossiers set responsable = v_moi where id = p_id and responsable is null;
end $$;

-- « Passer le dossier » à un autre membre du bureau (ou le remettre à prendre).
create function public.passer_dossier(p_id uuid, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_responsable_dossier(p_id);
  perform public.exiger_membre_actif(p_membre);
  if p_membre is not null and exists (select 1 from public.membres where id = p_membre and role = 'formateur') then
    raise exception 'Un dossier se confie à un membre du bureau' using errcode = '22023';
  end if;
  update public.dossiers set responsable = p_membre where id = p_id;
end $$;

-- Avancer (ou revenir) d'une étape ; rend l'étape d'avant, pour « Annuler ».
create function public.changer_etape_dossier(p_id uuid, p_etape public.etape_dossier) returns public.etape_dossier
language plpgsql security definer set search_path = '' as $$
declare
  v_avant public.etape_dossier;
begin
  perform public.exiger_responsable_dossier(p_id);
  select etape into v_avant from public.dossiers where id = p_id and sorte = 'affaire' and clos_le is null for update;
  if not found then
    raise exception 'Ce dossier n''a pas d''étapes, ou il est clos' using errcode = '22023';
  end if;
  if v_avant is distinct from p_etape then
    update public.dossiers set etape = p_etape, etape_le = now() where id = p_id;
  end if;
  return v_avant;
end $$;

create function public.clore_dossier(p_id uuid, p_issue text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_responsable_dossier(p_id);
  if p_issue is null or p_issue not in ('termine', 'sans_suite') then
    raise exception 'Issue inconnue' using errcode = '22023';
  end if;
  update public.dossiers set clos_le = coalesce(clos_le, now()), issue = p_issue where id = p_id;
end $$;

create function public.rouvrir_dossier(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_responsable_dossier(p_id);
  update public.dossiers set clos_le = null, issue = null where id = p_id;
end $$;

create function public.ajouter_note_dossier(p_id uuid, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform public.exiger_bureau();
  insert into public.dossiers_notes (dossier, auteur, texte) values (p_id, public.membre_courant_id(), btrim(p_texte))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function
  public.enregistrer_client(uuid, text, text, text, text, text, text, boolean, boolean, text),
  public.enregistrer_contact(uuid, uuid, text, text, text, text, text),
  public.retirer_contact(uuid),
  public.creer_dossier(public.sorte_dossier, text, uuid, uuid, text),
  public.modifier_dossier(uuid, text, uuid, text),
  public.prendre_dossier(uuid),
  public.passer_dossier(uuid, uuid),
  public.changer_etape_dossier(uuid, public.etape_dossier),
  public.clore_dossier(uuid, text),
  public.rouvrir_dossier(uuid),
  public.ajouter_note_dossier(uuid, text)
from public, anon;
grant execute on function
  public.enregistrer_client(uuid, text, text, text, text, text, text, boolean, boolean, text),
  public.enregistrer_contact(uuid, uuid, text, text, text, text, text),
  public.retirer_contact(uuid),
  public.creer_dossier(public.sorte_dossier, text, uuid, uuid, text),
  public.modifier_dossier(uuid, text, uuid, text),
  public.prendre_dossier(uuid),
  public.passer_dossier(uuid, uuid),
  public.changer_etape_dossier(uuid, public.etape_dossier),
  public.clore_dossier(uuid, text),
  public.rouvrir_dossier(uuid),
  public.ajouter_note_dossier(uuid, text)
to authenticated;

-- Une tâche ou un événement créé depuis un dossier lui appartient.
drop function public.creer_tache(text, text, uuid, date);
create function public.creer_tache(
  p_titre text, p_note text default null, p_responsable uuid default null, p_echeance date default null, p_dossier uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.est_du_bureau() then
    raise exception 'Réservé au bureau' using errcode = '42501';
  end if;
  perform public.exiger_membre_actif(p_responsable);
  insert into public.taches (titre, note, responsable, echeance, cree_par, dossier)
  values (btrim(p_titre), nullif(btrim(p_note), ''), p_responsable, p_echeance, public.membre_courant_id(), p_dossier)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.creer_tache(text, text, uuid, date, uuid) from public, anon;
grant execute on function public.creer_tache(text, text, uuid, date, uuid) to authenticated;

drop function public.enregistrer_evenement(uuid, public.sorte_evenement, text, date, date, time, time, text, text, boolean, uuid);
create function public.enregistrer_evenement(
  p_id uuid, p_sorte public.sorte_evenement, p_titre text, p_jour date, p_jour_fin date,
  p_heure_debut time, p_heure_fin time, p_lieu text, p_note text, p_a_confirmer boolean, p_membre uuid,
  p_dossier uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_titre text := btrim(coalesce(p_titre, ''));
  v_membre uuid := case when p_sorte = 'absence' then coalesce(p_membre, public.membre_courant_id()) end;
  v_dossier uuid := case when p_sorte = 'absence' then null else p_dossier end;
begin
  perform public.exiger_bureau();
  if v_membre is not null then
    perform public.exiger_membre_actif(v_membre);
    if v_titre = '' then
      select m.prenom || ' absent' into v_titre from public.membres m where m.id = v_membre;
    end if;
  end if;
  if v_id is null then
    insert into public.evenements (sorte, titre, jour, jour_fin, heure_debut, heure_fin, lieu, note, a_confirmer, membre, cree_par, dossier)
    values (p_sorte, v_titre, p_jour, nullif(p_jour_fin, p_jour), p_heure_debut, p_heure_fin,
            nullif(btrim(p_lieu), ''), nullif(btrim(p_note), ''), coalesce(p_a_confirmer, false) and p_sorte <> 'absence',
            v_membre, public.membre_courant_id(), v_dossier)
    returning id into v_id;
  else
    update public.evenements set
      sorte = p_sorte, titre = v_titre, jour = p_jour, jour_fin = nullif(p_jour_fin, p_jour),
      heure_debut = p_heure_debut, heure_fin = p_heure_fin,
      lieu = nullif(btrim(p_lieu), ''), note = nullif(btrim(p_note), ''),
      a_confirmer = coalesce(p_a_confirmer, false) and p_sorte <> 'absence', membre = v_membre, dossier = v_dossier
    where id = v_id;
    if not found then
      raise exception 'Événement introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;
revoke all on function public.enregistrer_evenement(uuid, public.sorte_evenement, text, date, date, time, time, text, text, boolean, uuid, uuid) from public, anon;
grant execute on function public.enregistrer_evenement(uuid, public.sorte_evenement, text, date, date, time, time, text, text, boolean, uuid, uuid) to authenticated;

-- Notifications des dossiers : confié à toi, à prendre, passé, une note laissée.
create function public.notifier_dossiers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lien text := '/dossiers/' || new.id;
  v_texte text;
  v_m record;
begin
  select coalesce(c.nom || ' · ', '') || new.titre into v_texte from (select 1) x left join public.clients c on c.id = new.client;
  if tg_op = 'INSERT' then
    if new.responsable is not null then
      perform public.notifier(new.responsable, 'dossiers', public.prenom_acteur() || ' t’a confié un dossier', v_texte, v_lien);
    else
      for v_m in select id from public.membres where actif and role <> 'formateur' loop
        perform public.notifier(v_m.id, 'dossiers', 'Nouveau dossier à prendre', v_texte, v_lien);
      end loop;
    end if;
  elsif new.responsable is distinct from old.responsable and new.responsable is not null then
    perform public.notifier(new.responsable, 'dossiers', public.prenom_acteur() || ' t’a passé un dossier', v_texte, v_lien);
  end if;
  return new;
end $$;
create trigger dossiers_notifications after insert or update on public.dossiers for each row execute function public.notifier_dossiers();

create function public.notifier_notes_dossier() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
begin
  select d.id, d.titre, d.responsable into v_d from public.dossiers d where d.id = new.dossier;
  perform public.notifier(v_d.responsable, 'dossiers', public.prenom_acteur() || ' a laissé une note', v_d.titre || ' : ' || new.texte,
                          '/dossiers/' || v_d.id, 'note:' || v_d.id);
  return new;
end $$;
create trigger dossiers_notes_notifications after insert on public.dossiers_notes for each row execute function public.notifier_notes_dossier();
revoke all on function public.notifier_dossiers(), public.notifier_notes_dossier() from public, anon, authenticated;

-- Réglages : l'interrupteur « Dossiers ».
create or replace function public.regler_notifications(p_telephone jsonb, p_heures_calmes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  insert into public.preferences_notifications (membre, telephone, heures_calmes)
  values (v_moi, jsonb_build_object(
    'taches', coalesce((p_telephone ->> 'taches')::boolean, true),
    'agenda', coalesce((p_telephone ->> 'agenda')::boolean, true),
    'messages', coalesce((p_telephone ->> 'messages')::boolean, true),
    'dossiers', coalesce((p_telephone ->> 'dossiers')::boolean, true)), coalesce(p_heures_calmes, true))
  on conflict (membre) do update set telephone = excluded.telephone, heures_calmes = excluded.heures_calmes, maj_le = now();
end $$;

-- La recherche trouve aussi les dossiers et les clients (le bureau seul les voit).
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
