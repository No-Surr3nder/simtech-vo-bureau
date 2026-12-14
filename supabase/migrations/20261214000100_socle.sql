-- Socle de l'appli Bureau : membres, journal d'audit, demandes de code de connexion.
-- Toutes les tables sont protégées par RLS. Les changements de membres passent par des
-- fonctions qui vérifient elles-mêmes les droits, et chaque changement est journalisé.

create type public.role_membre as enum (
  'president', 'vice_president', 'tresorier', 'secretaire', 'membre_bureau', 'formateur'
);

create table public.membres (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique check (email = lower(btrim(email)) and email like '%_@_%._%'),
  prenom text not null check (char_length(btrim(prenom)) between 1 and 60),
  nom text not null check (char_length(btrim(nom)) between 1 and 80),
  role public.role_membre not null,
  est_admin boolean not null default false,
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.membres is 'Personnes qui ont accès au Bureau. user_id se remplit à la première connexion.';

create table public.journal (
  id bigint generated always as identity primary key,
  le timestamptz not null default now(),
  auteur uuid references public.membres (id) on delete set null,
  action text not null,
  objet text not null,
  objet_id text,
  avant jsonb,
  apres jsonb
);
comment on table public.journal is 'Journal d''audit : qui a changé quoi, quand, avant et après. Ni modifiable ni effaçable par l''appli.';
create index journal_le_idx on public.journal (le desc);

create table public.demandes_code (
  id bigint generated always as identity primary key,
  email text not null,
  le timestamptz not null default now()
);
comment on table public.demandes_code is 'Demandes de code de connexion, pour limiter les essais. Accès serveur uniquement.';
create index demandes_code_email_le_idx on public.demandes_code (email, le desc);

-- Droits : rien pour les visiteurs, le strict nécessaire pour les personnes connectées.
alter table public.membres enable row level security;
alter table public.journal enable row level security;
alter table public.demandes_code enable row level security;
revoke all on public.membres, public.journal, public.demandes_code from anon, authenticated;
grant select on public.membres to authenticated;
grant update (prenom, nom) on public.membres to authenticated;
grant select on public.journal to authenticated;

-- Qui est la personne connectée ?
create function public.membre_courant_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.membres m where m.user_id = (select auth.uid()) and m.actif
$$;

create function public.est_du_bureau() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membres m
    where m.user_id = (select auth.uid()) and m.actif and m.role <> 'formateur'
  )
$$;

create function public.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membres m
    where m.user_id = (select auth.uid()) and m.actif and m.est_admin
  )
$$;

revoke all on function public.membre_courant_id(), public.est_du_bureau(), public.est_admin() from public, anon;
grant execute on function public.membre_courant_id(), public.est_du_bureau(), public.est_admin() to authenticated;

create policy "Le bureau voit tous les membres, chacun se voit" on public.membres
  for select to authenticated
  using (public.est_du_bureau() or user_id = (select auth.uid()));

create policy "Chacun corrige son prénom et son nom" on public.membres
  for update to authenticated
  using (user_id = (select auth.uid()) and actif)
  with check (user_id = (select auth.uid()));

create policy "Le bureau lit le journal" on public.journal
  for select to authenticated
  using (public.est_du_bureau());

-- Date de mise à jour et journal.
create function public.toucher_maj_le() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.maj_le := now();
  return new;
end $$;

create trigger membres_maj_le before update on public.membres
  for each row execute function public.toucher_maj_le();

create function public.journaliser() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.journal (auteur, action, objet, objet_id, avant, apres)
  values (
    public.membre_courant_id(),
    lower(tg_op),
    tg_table_name,
    case when tg_op = 'DELETE' then old.id::text else new.id::text end,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;
revoke all on function public.journaliser(), public.toucher_maj_le() from public, anon, authenticated;

create trigger membres_journal after insert or update or delete on public.membres
  for each row execute function public.journaliser();

-- Gestion des accès, réservée aux administrateurs.
create function public.inviter_membre(
  p_email text, p_prenom text, p_nom text, p_role public.role_membre, p_admin boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  insert into public.membres (email, prenom, nom, role, est_admin)
  values (lower(btrim(p_email)), btrim(p_prenom), btrim(p_nom), p_role, coalesce(p_admin, false))
  returning id into v_id;
  return v_id;
end $$;

create function public.changer_acces_membre(p_id uuid, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  if not p_actif and p_id = public.membre_courant_id() then
    raise exception 'Tu ne peux pas retirer ton propre accès' using errcode = '42501';
  end if;
  if not p_actif and exists (select 1 from public.membres where id = p_id and est_admin)
     and (select count(*) from public.membres where est_admin and actif and id <> p_id) < 1 then
    raise exception 'Il faut garder au moins un administrateur' using errcode = '42501';
  end if;
  update public.membres set actif = p_actif where id = p_id;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;
end $$;

revoke all on function public.inviter_membre(text, text, text, public.role_membre, boolean), public.changer_acces_membre(uuid, boolean) from public, anon;
grant execute on function public.inviter_membre(text, text, text, public.role_membre, boolean), public.changer_acces_membre(uuid, boolean) to authenticated;
