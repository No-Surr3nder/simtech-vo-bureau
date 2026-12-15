-- Étape 5 : les documents officiels de l'asso (statuts, comptes rendus, attestations, assurance, banque),
-- envoyés dans l'appli et lus par le bureau seul ; et le téléphone des membres, pour l'annuaire et l'équipe.

-- Le téléphone : facultatif, chacun corrige le sien (comme son prénom et son nom).
alter table public.membres add column telephone text check (telephone ~ '^\+?[0-9 .]{6,20}$');
grant update (telephone) on public.membres to authenticated;
drop policy "Chacun corrige son prénom et son nom" on public.membres;
create policy "Chacun corrige son prénom, son nom et son téléphone" on public.membres
  for update to authenticated
  using (user_id = (select auth.uid()) and actif)
  with check (user_id = (select auth.uid()));

-- Mes sessions : l'équipe a aussi le téléphone de chacun (« sur place, appelle Loïc »).
create or replace function public.mes_sessions() returns table (
  id uuid, titre text, jour date, jour_fin date, heure_debut time, heure_fin time, lieu text, lieu_lon double precision, lieu_lat double precision,
  a_confirmer boolean, annule boolean, stagiaires smallint, consignes text, client text, equipe jsonb, responsable boolean
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.titre, e.jour, e.jour_fin, e.heure_debut, e.heure_fin, e.lieu, e.lieu_lon, e.lieu_lat, e.a_confirmer, e.annule_le is not null,
         e.stagiaires, e.consignes,
         (select c.nom from public.dossiers d join public.clients c on c.id = d.client where d.id = e.dossier),
         (select coalesce(jsonb_agg(jsonb_build_object('id', q.membre, 'prenom', m.prenom, 'responsable', q.responsable, 'telephone', m.telephone) order by q.responsable desc, m.prenom), '[]')
          from public.equipes q join public.membres m on m.id = q.membre where q.evenement = e.id),
         moi.responsable
  from public.evenements e
  join public.equipes moi on moi.evenement = e.id and moi.membre = public.membre_courant_id()
  where e.sorte = 'formation'
  order by e.jour, e.heure_debut nulls first
$$;

-- 20 Mo par document, des PDF ou des images (une attestation photographiée).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

create type public.sorte_document as enum ('statuts', 'compte_rendu', 'attestation', 'assurance', 'banque', 'autre');

create table public.documents (
  id uuid primary key,
  titre text not null check (char_length(btrim(titre)) between 1 and 160),
  sorte public.sorte_document not null,
  -- La date du document lui-même (une réunion, une attestation), pas celle de l'envoi.
  le date,
  chemin text not null unique check (chemin ~ '^[0-9a-f-]{36}/[^/]{1,200}$'),
  nom_fichier text not null check (char_length(nom_fichier) between 1 and 200),
  type_mime text check (char_length(type_mime) <= 200),
  taille bigint not null check (taille > 0),
  ajoute_par uuid not null references public.membres (id),
  ajoute_le timestamptz not null default now()
);
comment on table public.documents is 'Les documents officiels de l''asso (tiroir « documents »), pour le bureau.';
alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select on public.documents to authenticated;
create policy "Le bureau voit les documents" on public.documents for select to authenticated using ((select public.est_du_bureau()));
create trigger documents_journal after insert or update or delete on public.documents for each row execute function public.journaliser();

create policy "Le bureau dépose les documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (select public.est_du_bureau()) and name ~ '^[0-9a-f-]{36}/[^/]{1,200}$');
create policy "Le bureau lit les documents" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (select public.est_du_bureau()));
create policy "Un administrateur efface un document retiré" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (select public.est_admin()) and not exists (select 1 from public.documents d where d.chemin = name));

create function public.ajouter_document(p_id uuid, p_chemin text, p_titre text, p_sorte public.sorte_document, p_le date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_objet record;
begin
  perform public.exiger_bureau();
  if p_chemin is null or not starts_with(p_chemin, p_id::text || '/') then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'documents' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  insert into public.documents (id, titre, sorte, le, chemin, nom_fichier, type_mime, taille, ajoute_par)
  values (p_id, btrim(p_titre), p_sorte, p_le, p_chemin, substr(p_chemin, 38), v_objet.metadata ->> 'mimetype',
          coalesce((v_objet.metadata ->> 'size')::bigint, 1), public.membre_courant_id());
  return p_id;
end $$;

-- Retirer un document : un administrateur seul (la règle des suppressions). Renvoie le chemin, à effacer du tiroir.
create function public.retirer_document(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_chemin text;
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  delete from public.documents where id = p_id returning chemin into v_chemin;
  if v_chemin is null then
    raise exception 'Document introuvable' using errcode = 'P0002';
  end if;
  return v_chemin;
end $$;

revoke all on function public.ajouter_document(uuid, text, text, public.sorte_document, date), public.retirer_document(uuid) from public, anon;
grant execute on function public.ajouter_document(uuid, text, text, public.sorte_document, date), public.retirer_document(uuid) to authenticated;
