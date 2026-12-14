-- Étape 2 : les tâches. Trois états (à faire, en cours, fini) et un responsable.
-- Une tâche sans responsable est « à prendre » : le premier qui la prend s'en occupe.
-- Lecture par RLS ; chaque changement passe par une fonction qui vérifie les droits,
-- et chaque changement est journalisé (le fil d'une tâche se lit dans le journal).

create type public.etat_tache as enum ('a_faire', 'en_cours', 'fini');

create table public.taches (
  id uuid primary key default gen_random_uuid(),
  titre text not null check (char_length(btrim(titre)) between 1 and 160),
  note text check (note is null or char_length(note) <= 2000),
  responsable uuid references public.membres (id),
  echeance date,
  etat public.etat_tache not null default 'a_faire',
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  fini_le timestamptz,
  constraint taches_responsable_si_commencee check (etat = 'a_faire' or responsable is not null),
  constraint taches_fini_le check ((etat = 'fini') = (fini_le is not null))
);
comment on table public.taches is 'Tâches du bureau. responsable vide = à prendre.';
create index taches_ouvertes_idx on public.taches (responsable, echeance) where etat <> 'fini';
create index taches_fini_le_idx on public.taches (fini_le desc) where etat = 'fini';

create table public.taches_mots (
  id uuid primary key default gen_random_uuid(),
  tache uuid not null references public.taches (id) on delete cascade,
  auteur uuid not null references public.membres (id),
  texte text not null check (char_length(btrim(texte)) between 1 and 1000),
  cree_le timestamptz not null default now()
);
comment on table public.taches_mots is 'Les mots laissés sur une tâche, visibles de ceux qui voient la tâche.';
create index taches_mots_tache_idx on public.taches_mots (tache, cree_le);
create index journal_objet_idx on public.journal (objet, objet_id, le);

alter table public.taches enable row level security;
alter table public.taches_mots enable row level security;
revoke all on public.taches, public.taches_mots from anon, authenticated;
grant select on public.taches, public.taches_mots to authenticated;

-- Le bureau voit toutes les tâches ; un formateur, seulement celles qui le concernent.
create policy "Le bureau voit les tâches, chacun voit les siennes" on public.taches
  for select to authenticated
  using (
    public.est_du_bureau()
    or responsable = (select public.membre_courant_id())
    or cree_par = (select public.membre_courant_id())
  );

create policy "On voit les mots des tâches qu'on voit" on public.taches_mots
  for select to authenticated
  using (exists (select 1 from public.taches t where t.id = tache));

create trigger taches_maj_le before update on public.taches
  for each row execute function public.toucher_maj_le();
create trigger taches_journal after insert or update or delete on public.taches
  for each row execute function public.journaliser();
create trigger taches_mots_journal after insert or update or delete on public.taches_mots
  for each row execute function public.journaliser();

-- Contrôles communs.
create function public.exiger_membre_actif(p_membre uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_membre is not null and not exists (select 1 from public.membres where id = p_membre and actif) then
    raise exception 'Ce membre n''a pas d''accès' using errcode = '22023';
  end if;
end $$;

create function public.peut_agir_sur_tache(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_du_bureau() or exists (
    select 1 from public.taches t
    where t.id = p_id and t.responsable = public.membre_courant_id()
  )
$$;
revoke all on function public.exiger_membre_actif(uuid), public.peut_agir_sur_tache(uuid) from public, anon, authenticated;

-- Créer : réservé au bureau.
create function public.creer_tache(
  p_titre text, p_note text default null, p_responsable uuid default null, p_echeance date default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.est_du_bureau() then
    raise exception 'Réservé au bureau' using errcode = '42501';
  end if;
  perform public.exiger_membre_actif(p_responsable);
  insert into public.taches (titre, note, responsable, echeance, cree_par)
  values (btrim(p_titre), nullif(btrim(p_note), ''), p_responsable, p_echeance, public.membre_courant_id())
  returning id into v_id;
  return v_id;
end $$;

-- Modifier le titre, la note, la date et le responsable : réservé au bureau.
-- Remettre une tâche « à prendre » la remet aussi « à faire ».
create function public.modifier_tache(
  p_id uuid, p_titre text, p_note text, p_responsable uuid, p_echeance date
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_du_bureau() then
    raise exception 'Réservé au bureau' using errcode = '42501';
  end if;
  perform public.exiger_membre_actif(p_responsable);
  update public.taches set
    titre = btrim(p_titre),
    note = nullif(btrim(p_note), ''),
    responsable = p_responsable,
    echeance = p_echeance,
    etat = case when p_responsable is null then 'a_faire'::public.etat_tache else etat end,
    fini_le = case when p_responsable is null then null else fini_le end
  where id = p_id;
  if not found then
    raise exception 'Tâche introuvable' using errcode = 'P0002';
  end if;
end $$;

-- « Je prends » : seulement si personne ne l'a prise entre-temps.
create function public.prendre_tache(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_responsable uuid;
begin
  if not public.est_du_bureau() then
    raise exception 'Réservé au bureau' using errcode = '42501';
  end if;
  select responsable into v_responsable from public.taches where id = p_id for update;
  if not found then
    raise exception 'Tâche introuvable' using errcode = 'P0002';
  end if;
  if v_responsable is not null and v_responsable <> v_moi then
    raise exception 'Déjà prise' using errcode = 'BT001';
  end if;
  update public.taches set responsable = v_moi where id = p_id and responsable is null;
end $$;

-- Changer l'état : le bureau, ou le responsable de la tâche. Rend l'état d'avant, pour « Annuler ».
create function public.changer_etat_tache(p_id uuid, p_etat public.etat_tache) returns public.etat_tache
language plpgsql security definer set search_path = '' as $$
declare
  v_avant public.etat_tache;
begin
  if not public.peut_agir_sur_tache(p_id) then
    raise exception 'Pas ta tâche' using errcode = '42501';
  end if;
  select etat into v_avant from public.taches where id = p_id for update;
  if not found then
    raise exception 'Tâche introuvable' using errcode = 'P0002';
  end if;
  update public.taches set
    etat = p_etat,
    responsable = coalesce(responsable, case when p_etat <> 'a_faire' then public.membre_courant_id() end),
    fini_le = case when p_etat = 'fini' then coalesce(fini_le, now()) end
  where id = p_id;
  return v_avant;
end $$;

-- Laisser un mot : quiconque voit la tâche.
create function public.ajouter_mot_tache(p_id uuid, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
begin
  if not (public.est_du_bureau() or exists (
    select 1 from public.taches t where t.id = p_id and (t.responsable = v_moi or t.cree_par = v_moi)
  )) then
    raise exception 'Pas ta tâche' using errcode = '42501';
  end if;
  insert into public.taches_mots (tache, auteur, texte) values (p_id, v_moi, btrim(p_texte))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function
  public.creer_tache(text, text, uuid, date),
  public.modifier_tache(uuid, text, text, uuid, date),
  public.prendre_tache(uuid),
  public.changer_etat_tache(uuid, public.etat_tache),
  public.ajouter_mot_tache(uuid, text)
from public, anon;
grant execute on function
  public.creer_tache(text, text, uuid, date),
  public.modifier_tache(uuid, text, text, uuid, date),
  public.prendre_tache(uuid),
  public.changer_etat_tache(uuid, public.etat_tache),
  public.ajouter_mot_tache(uuid, text)
to authenticated;
