-- Étape 4 : les supports de formation (PowerPoint, PDF, vidéos courtes). Une bibliothèque tenue par le
-- bureau ; chaque formation choisit les siens ; son équipe les télécharge, et peut les garder sur son
-- téléphone pour les ouvrir sans réseau. Les fichiers sont dans le tiroir privé « supports ».

-- 50 Mo par fichier : la limite de l'offre gratuite de Supabase.
insert into storage.buckets (id, name, public, file_size_limit)
values ('supports', 'supports', false, 52428800);

create table public.supports (
  id uuid primary key,
  titre text not null check (char_length(btrim(titre)) between 1 and 160),
  -- « <id>/<nom du fichier> » dans le tiroir : l'identifiant en tête, choisi avant l'envoi.
  chemin text not null unique check (chemin ~ '^[0-9a-f-]{36}/[^/]{1,200}$'),
  nom_fichier text not null check (char_length(nom_fichier) between 1 and 200),
  type_mime text check (char_length(type_mime) <= 200),
  taille bigint not null check (taille > 0),
  ajoute_par uuid not null references public.membres (id),
  ajoute_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.supports is 'La bibliothèque des supports de formation (fichiers dans le tiroir « supports »).';

create table public.supports_sessions (
  id uuid primary key default gen_random_uuid(),
  evenement uuid not null references public.evenements (id) on delete cascade,
  support uuid not null references public.supports (id) on delete cascade,
  ajoute_par uuid references public.membres (id),
  ajoute_le timestamptz not null default now(),
  unique (evenement, support)
);
comment on table public.supports_sessions is 'Les supports choisis pour une formation : son équipe les voit.';
create index supports_sessions_support_idx on public.supports_sessions (support);

-- Un support est visible du bureau, et de l'équipe d'une formation qui l'a choisi.
create function public.support_visible(p_support uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_du_bureau() or exists (
    select 1 from public.supports_sessions ss join public.equipes q on q.evenement = ss.evenement
    where ss.support = p_support and q.membre = public.membre_courant_id())
$$;
create function public.fichier_support_visible(p_chemin text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.supports s where s.chemin = p_chemin and public.support_visible(s.id))
$$;
revoke all on function public.support_visible(uuid), public.fichier_support_visible(text) from public, anon;
grant execute on function public.support_visible(uuid), public.fichier_support_visible(text) to authenticated;

alter table public.supports enable row level security;
alter table public.supports_sessions enable row level security;
revoke all on public.supports, public.supports_sessions from anon, authenticated;
grant select on public.supports, public.supports_sessions to authenticated;
create policy "Le bureau et les équipes voient leurs supports" on public.supports for select to authenticated
  using ((select public.support_visible(id)));
create policy "Le bureau voit les supports des formations" on public.supports_sessions for select to authenticated
  using ((select public.est_du_bureau()));
create trigger supports_journal after insert or update or delete on public.supports for each row execute function public.journaliser();
create trigger supports_sessions_journal after insert or update or delete on public.supports_sessions for each row execute function public.journaliser();

-- Le tiroir : le bureau y dépose (jamais par-dessus un fichier), chacun lit ce qu'il a le droit de voir,
-- et le bureau n'efface qu'un fichier qui n'est plus dans la bibliothèque.
create policy "Le bureau dépose les supports" on storage.objects for insert to authenticated
  with check (bucket_id = 'supports' and (select public.est_du_bureau()) and name ~ '^[0-9a-f-]{36}/[^/]{1,200}$');
create policy "Chacun lit les supports qu'il peut voir" on storage.objects for select to authenticated
  using (bucket_id = 'supports' and public.fichier_support_visible(name));
create policy "Le bureau efface un support retiré" on storage.objects for delete to authenticated
  using (bucket_id = 'supports' and (select public.est_du_bureau()) and not exists (select 1 from public.supports s where s.chemin = name));

-- Après l'envoi du fichier : l'inscrire dans la bibliothèque (et, s'il le faut, dans une formation).
-- La taille et le type viennent du tiroir lui-même ; seul celui qui a déposé le fichier l'inscrit.
create function public.ajouter_support(p_id uuid, p_chemin text, p_titre text, p_evenement uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_objet record;
begin
  perform public.exiger_bureau();
  if p_chemin is null or not starts_with(p_chemin, p_id::text || '/') then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'supports' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  insert into public.supports (id, titre, chemin, nom_fichier, type_mime, taille, ajoute_par)
  values (p_id, btrim(p_titre), p_chemin, substr(p_chemin, 38), v_objet.metadata ->> 'mimetype',
          coalesce((v_objet.metadata ->> 'size')::bigint, 1), public.membre_courant_id());
  if p_evenement is not null then
    perform public.lier_support(p_evenement, p_id);
  end if;
  return p_id;
end $$;

-- Une nouvelle version du fichier, même titre et mêmes formations. Renvoie l'ancien chemin, à effacer.
create function public.remplacer_fichier_support(p_id uuid, p_chemin text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ancien text;
  v_objet record;
  v_s record;
begin
  perform public.exiger_bureau();
  select chemin, titre into v_s from public.supports where id = p_id for update;
  if not found then
    raise exception 'Support introuvable' using errcode = 'P0002';
  end if;
  if p_chemin is null or p_chemin !~ '^[0-9a-f-]{36}/[^/]{1,200}$' then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'supports' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  v_ancien := v_s.chemin;
  update public.supports set chemin = p_chemin, nom_fichier = substr(p_chemin, 38), type_mime = v_objet.metadata ->> 'mimetype',
    taille = coalesce((v_objet.metadata ->> 'size')::bigint, 1), maj_le = now()
  where id = p_id;
  return v_ancien;
end $$;

create function public.renommer_support(p_id uuid, p_titre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.supports set titre = btrim(p_titre), maj_le = now() where id = p_id;
  if not found then
    raise exception 'Support introuvable' using errcode = 'P0002';
  end if;
end $$;

-- Retirer un support de la bibliothèque (et de toutes les formations). Renvoie le chemin, à effacer du tiroir.
create function public.retirer_support(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_chemin text;
begin
  perform public.exiger_bureau();
  delete from public.supports where id = p_id returning chemin into v_chemin;
  if v_chemin is null then
    raise exception 'Support introuvable' using errcode = 'P0002';
  end if;
  return v_chemin;
end $$;

-- Choisir un support pour une formation : son équipe en est prévenue (sauf l'auteur).
create function public.lier_support(p_evenement uuid, p_support uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_e record;
  v_titre text;
  v_m record;
begin
  perform public.exiger_bureau();
  select id, titre, jour, jour_fin, annule_le into v_e from public.evenements where id = p_evenement and sorte = 'formation';
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
  select titre into v_titre from public.supports where id = p_support;
  if v_titre is null then
    raise exception 'Support introuvable' using errcode = 'P0002';
  end if;
  insert into public.supports_sessions (evenement, support, ajoute_par)
  values (p_evenement, p_support, public.membre_courant_id())
  on conflict (evenement, support) do nothing;
  if found and v_e.annule_le is null and coalesce(v_e.jour_fin, v_e.jour) >= (now() at time zone 'Europe/Paris')::date then
    for v_m in select q.membre from public.equipes q where q.evenement = p_evenement loop
      perform public.notifier(v_m.membre, 'agenda', 'Nouveau support : ' || v_titre, v_e.titre,
        public.lien_session(v_m.membre, p_evenement), 'supports:' || p_evenement);
    end loop;
  end if;
end $$;

create function public.delier_support(p_evenement uuid, p_support uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  delete from public.supports_sessions where evenement = p_evenement and support = p_support;
end $$;

-- Les supports de mes sessions (formateur ou membre de l'équipe) : de quoi les ouvrir, rien d'autre.
create function public.mes_supports() returns table (
  evenement uuid, id uuid, titre text, nom_fichier text, type_mime text, taille bigint, maj_le timestamptz
)
language sql stable security definer set search_path = '' as $$
  select ss.evenement, s.id, s.titre, s.nom_fichier, s.type_mime, s.taille, s.maj_le
  from public.supports_sessions ss
  join public.supports s on s.id = ss.support
  join public.equipes q on q.evenement = ss.evenement and q.membre = public.membre_courant_id()
  order by s.titre
$$;

revoke all on function public.ajouter_support(uuid, text, text, uuid), public.remplacer_fichier_support(uuid, text),
  public.renommer_support(uuid, text), public.retirer_support(uuid), public.lier_support(uuid, uuid),
  public.delier_support(uuid, uuid), public.mes_supports() from public, anon;
grant execute on function public.ajouter_support(uuid, text, text, uuid), public.remplacer_fichier_support(uuid, text),
  public.renommer_support(uuid, text), public.retirer_support(uuid), public.lier_support(uuid, uuid),
  public.delier_support(uuid, uuid), public.mes_supports() to authenticated;
