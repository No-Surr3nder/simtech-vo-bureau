-- Le nom d'un fichier rangé garde ses accents et ses espaces (« Convention signée.pdf ») : le tiroir,
-- lui, n'accepte qu'un nom simple. Le nom affiché est donc donné à part, et contrôlé ici.

drop function public.ranger_fichier_dossier(uuid, uuid, text, uuid);

create function public.ranger_fichier_dossier(p_id uuid, p_dossier uuid, p_chemin text, p_nom text, p_mail uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_objet record;
  v_nom text := btrim(coalesce(p_nom, ''));
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.dossiers where id = p_dossier) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if p_chemin is null or not starts_with(p_chemin, p_dossier::text || '/' || p_id::text || '/') then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  if char_length(v_nom) not between 1 and 200 or v_nom ~ '[/\\[:cntrl:]]' then
    raise exception 'Nom de fichier inattendu' using errcode = '22023';
  end if;
  if p_mail is not null and not exists (select 1 from public.mails where id = p_mail) then
    raise exception 'Mail introuvable' using errcode = 'P0002';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'dossiers' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  insert into public.fichiers_dossier (id, dossier, chemin, nom_fichier, type_mime, taille, mail, ajoute_par)
  values (p_id, p_dossier, p_chemin, v_nom, v_objet.metadata ->> 'mimetype',
          coalesce((v_objet.metadata ->> 'size')::bigint, 1), p_mail, public.membre_courant_id());
  return p_id;
end $$;

revoke all on function public.ranger_fichier_dossier(uuid, uuid, text, text, uuid) from public, anon;
grant execute on function public.ranger_fichier_dossier(uuid, uuid, text, text, uuid) to authenticated;
