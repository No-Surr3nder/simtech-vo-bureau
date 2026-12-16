-- Les fichiers d'un dossier : une pièce jointe reçue par mail (ou tout autre fichier) rangée dans le
-- dossier du client, dans le tiroir privé « dossiers ». Lus par le bureau seul. Le fichier est copié
-- depuis la boîte par le serveur, avec la connexion de la personne ; la boîte n'est pas touchée.

insert into storage.buckets (id, name, public, file_size_limit)
values ('dossiers', 'dossiers', false, 26214400);

create table public.fichiers_dossier (
  id uuid primary key,
  dossier uuid not null references public.dossiers (id) on delete cascade,
  -- Rangé dans le tiroir sous « dossier/id/nom » : un nom par fichier, jamais deux fichiers au même endroit.
  chemin text not null unique check (chemin ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]{1,200}$'),
  nom_fichier text not null check (char_length(nom_fichier) between 1 and 200),
  type_mime text check (char_length(type_mime) <= 200),
  taille bigint not null check (taille > 0),
  -- La pièce jointe d'où il vient, s'il vient d'un mail.
  mail uuid references public.mails (id) on delete set null,
  ajoute_par uuid not null references public.membres (id),
  ajoute_le timestamptz not null default now()
);
comment on table public.fichiers_dossier is 'Les fichiers d''un dossier (tiroir « dossiers »), pour le bureau : souvent des pièces jointes reçues par mail.';
create index fichiers_dossier_dossier_idx on public.fichiers_dossier (dossier, ajoute_le desc);
create index fichiers_dossier_mail_idx on public.fichiers_dossier (mail);
alter table public.fichiers_dossier enable row level security;
revoke all on public.fichiers_dossier from anon, authenticated;
grant select on public.fichiers_dossier to authenticated;
create policy "Le bureau voit les fichiers des dossiers" on public.fichiers_dossier for select to authenticated using ((select public.est_du_bureau()));
create trigger fichiers_dossier_journal after insert or update or delete on public.fichiers_dossier for each row execute function public.journaliser();

create policy "Le bureau dépose les fichiers des dossiers" on storage.objects for insert to authenticated
  with check (bucket_id = 'dossiers' and (select public.est_du_bureau()) and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]{1,200}$');
create policy "Le bureau lit les fichiers des dossiers" on storage.objects for select to authenticated
  using (bucket_id = 'dossiers' and (select public.est_du_bureau()));
create policy "Un fichier retiré s'efface du tiroir" on storage.objects for delete to authenticated
  using (bucket_id = 'dossiers' and (select public.est_du_bureau()) and (owner_id = (select auth.uid())::text or (select public.est_admin()))
         and not exists (select 1 from public.fichiers_dossier f where f.chemin = name));

-- Inscrire un fichier déposé : le bureau ; taille et type lus dans le tiroir, jamais déclarés.
create function public.ranger_fichier_dossier(p_id uuid, p_dossier uuid, p_chemin text, p_mail uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_objet record;
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.dossiers where id = p_dossier) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if p_chemin is null or not starts_with(p_chemin, p_dossier::text || '/' || p_id::text || '/') then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'dossiers' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  insert into public.fichiers_dossier (id, dossier, chemin, nom_fichier, type_mime, taille, mail, ajoute_par)
  values (p_id, p_dossier, p_chemin, substr(p_chemin, 75), v_objet.metadata ->> 'mimetype',
          coalesce((v_objet.metadata ->> 'size')::bigint, 1), p_mail, public.membre_courant_id());
  return p_id;
end $$;

-- Retirer un fichier : celui qui l'a rangé, ou un administrateur. Renvoie le chemin, à effacer du tiroir.
create function public.retirer_fichier_dossier(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_chemin text;
begin
  perform public.exiger_bureau();
  delete from public.fichiers_dossier
  where id = p_id and (ajoute_par = public.membre_courant_id() or public.est_admin())
  returning chemin into v_chemin;
  if v_chemin is null then
    raise exception 'Fichier introuvable, ou rangé par un autre membre' using errcode = 'P0002';
  end if;
  return v_chemin;
end $$;

revoke all on function public.ranger_fichier_dossier(uuid, uuid, text, uuid), public.retirer_fichier_dossier(uuid) from public, anon;
grant execute on function public.ranger_fichier_dossier(uuid, uuid, text, uuid), public.retirer_fichier_dossier(uuid) to authenticated;
