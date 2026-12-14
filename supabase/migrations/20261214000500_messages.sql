-- Étape 2 : les messages entre nous. Une discussion « Général » pour tout le bureau, et des
-- discussions choisies (quelques membres, formateurs compris). Les messages arrivent en direct.
--
-- Pas de journal d'audit ici, volontairement : le journal est lisible par tout le bureau, et
-- il recopierait le texte des discussions choisies. Le message lui-même est la trace : il est
-- horodaté, signé, et on ne peut ni le modifier ni l'effacer depuis l'appli.

create table public.fils (
  id uuid primary key default gen_random_uuid(),
  titre text not null check (char_length(btrim(titre)) between 1 and 120),
  general boolean not null default false,
  cree_par uuid references public.membres (id),
  cree_le timestamptz not null default now(),
  dernier_message_le timestamptz not null default now()
);
comment on table public.fils is 'Discussions. general : tout le bureau ; sinon, les membres de fils_membres.';
create unique index fils_un_seul_general on public.fils (general) where general;
create index fils_dernier_message_idx on public.fils (dernier_message_le desc);

create table public.fils_membres (
  fil uuid not null references public.fils (id) on delete cascade,
  membre uuid not null references public.membres (id),
  ajoute_le timestamptz not null default now(),
  primary key (fil, membre)
);
create index fils_membres_membre_idx on public.fils_membres (membre);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  fil uuid not null references public.fils (id) on delete cascade,
  auteur uuid not null references public.membres (id),
  texte text not null check (char_length(btrim(texte)) between 1 and 4000),
  cree_le timestamptz not null default now()
);
create index messages_fil_idx on public.messages (fil, cree_le);
create index messages_auteur_idx on public.messages (auteur);

create table public.lectures (
  fil uuid not null references public.fils (id) on delete cascade,
  membre uuid not null references public.membres (id),
  lu_le timestamptz not null default now(),
  primary key (fil, membre)
);
create index lectures_membre_idx on public.lectures (membre);

-- Qui voit une discussion : tout le bureau pour « Général », ses membres pour les autres.
-- Fonction à droits étendus, pour que les règles des tables ne se citent pas en boucle.
create function public.peut_voir_fil(p_fil uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.fils f
    where f.id = p_fil and (
      (f.general and public.est_du_bureau())
      or exists (select 1 from public.fils_membres fm where fm.fil = f.id and fm.membre = public.membre_courant_id())
    )
  )
$$;
revoke all on function public.peut_voir_fil(uuid) from public, anon;
grant execute on function public.peut_voir_fil(uuid) to authenticated;

alter table public.fils enable row level security;
alter table public.fils_membres enable row level security;
alter table public.messages enable row level security;
alter table public.lectures enable row level security;
revoke all on public.fils, public.fils_membres, public.messages, public.lectures from anon, authenticated;
grant select on public.fils, public.fils_membres, public.messages, public.lectures to authenticated;

create policy "On voit ses discussions" on public.fils for select to authenticated using (public.peut_voir_fil(id));
create policy "On voit qui est dans ses discussions" on public.fils_membres for select to authenticated using (public.peut_voir_fil(fil));
create policy "On lit les messages de ses discussions" on public.messages for select to authenticated using (public.peut_voir_fil(fil));
create policy "Chacun voit ce qu'il a lu" on public.lectures for select to authenticated using (membre = (select public.membre_courant_id()));

-- La discussion de tout le bureau.
insert into public.fils (titre, general) values ('Général', true);

-- Créer une discussion choisie : le bureau. L'auteur en fait partie d'office.
create function public.creer_fil(p_titre text, p_membres uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
begin
  perform public.exiger_bureau();
  if exists (select 1 from unnest(coalesce(p_membres, '{}')) m where not exists (select 1 from public.membres where id = m and actif)) then
    raise exception 'Un membre choisi n''a pas d''accès' using errcode = '22023';
  end if;
  insert into public.fils (titre, cree_par) values (btrim(p_titre), v_moi) returning id into v_id;
  insert into public.fils_membres (fil, membre)
  select v_id, m from (select unnest(coalesce(p_membres, '{}')) union select v_moi) as t(m);
  return v_id;
end $$;

-- Ajouter des membres à une discussion choisie : un membre du bureau qui en fait partie.
create function public.ajouter_au_fil(p_fil uuid, p_membres uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.fils_membres where fil = p_fil and membre = public.membre_courant_id()) then
    raise exception 'Pas ta discussion' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(coalesce(p_membres, '{}')) m where not exists (select 1 from public.membres where id = m and actif)) then
    raise exception 'Un membre choisi n''a pas d''accès' using errcode = '22023';
  end if;
  insert into public.fils_membres (fil, membre) select p_fil, unnest(p_membres) on conflict do nothing;
end $$;

-- Écrire : quiconque voit la discussion. Envoyer, c'est aussi avoir tout lu jusque-là.
create function public.envoyer_message(p_fil uuid, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
begin
  if v_moi is null or not public.peut_voir_fil(p_fil) then
    raise exception 'Pas ta discussion' using errcode = '42501';
  end if;
  insert into public.messages (fil, auteur, texte) values (p_fil, v_moi, btrim(p_texte)) returning id into v_id;
  update public.fils set dernier_message_le = now() where id = p_fil;
  insert into public.lectures (fil, membre, lu_le) values (p_fil, v_moi, now())
  on conflict (fil, membre) do update set lu_le = excluded.lu_le;
  return v_id;
end $$;

create function public.marquer_lu(p_fil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null or not public.peut_voir_fil(p_fil) then
    raise exception 'Pas ta discussion' using errcode = '42501';
  end if;
  insert into public.lectures (fil, membre, lu_le) values (p_fil, v_moi, now())
  on conflict (fil, membre) do update set lu_le = excluded.lu_le;
end $$;

-- Les messages des autres arrivés depuis ta dernière lecture, par discussion. Droits de la personne.
create function public.non_lus() returns table (fil uuid, nombre integer)
language sql stable security invoker set search_path = '' as $$
  select m.fil, count(*)::integer
  from public.messages m
  left join public.lectures l on l.fil = m.fil and l.membre = public.membre_courant_id()
  where m.auteur <> public.membre_courant_id() and (l.lu_le is null or m.cree_le > l.lu_le)
  group by m.fil
$$;

revoke all on function
  public.creer_fil(text, uuid[]), public.ajouter_au_fil(uuid, uuid[]),
  public.envoyer_message(uuid, text), public.marquer_lu(uuid), public.non_lus()
from public, anon;
grant execute on function
  public.creer_fil(text, uuid[]), public.ajouter_au_fil(uuid, uuid[]),
  public.envoyer_message(uuid, text), public.marquer_lu(uuid), public.non_lus()
to authenticated;

-- En direct : l'appli écoute les nouveaux messages (la règle de lecture s'applique aussi ici).
alter publication supabase_realtime add table public.messages;
