-- Vérification des fichiers d'un dossier, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000d6', 'fd-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d7', 'fd-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d8', 'fd-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000d601', '00000000-0000-4000-8000-0000000000d6', 'fd-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000d701', '00000000-0000-4000-8000-0000000000d7', 'fd-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000d801', '00000000-0000-4000-8000-0000000000d8', 'fd-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
insert into public.dossiers (id, sorte, titre, cree_par) values
  ('00000000-0000-4000-8000-00000000d6d6', 'projet', 'Dossier essai', '00000000-0000-4000-8000-00000000d601');
-- Le fichier déposé par A dans le tiroir (ce que fait le serveur avec sa connexion).
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('dossiers', '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf', '00000000-0000-4000-8000-0000000000d6', '{"mimetype":"application/pdf","size":1234}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d8","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.ranger_fichier_dossier('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000d6d6',
      '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf', 'Convention signée.pdf', null);
    raise exception 'ECHEC : un formateur range un fichier';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d7","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.ranger_fichier_dossier('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000d6d6',
      '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf', 'Convention signée.pdf', null);
    raise exception 'ECHEC : B inscrit le fichier déposé par A';
  exception when no_data_found then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d6","role":"authenticated"}', true);
do $$
declare v record;
begin
  begin
    perform public.ranger_fichier_dossier('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000d6d6', 'autre/chemin.pdf', 'x.pdf', null);
    raise exception 'ECHEC : chemin inattendu accepté';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.ranger_fichier_dossier('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000d6d6',
      '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf', '../etc/passwd', null);
    raise exception 'ECHEC : nom avec barre oblique accepté';
  exception when invalid_parameter_value then null; end;
  perform public.ranger_fichier_dossier('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000d6d6',
    '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf', 'Convention signée.pdf', null);
  select * into v from public.fichiers_dossier where id = '00000000-0000-4000-8000-00000000f001';
  if v.nom_fichier <> 'Convention signée.pdf' or v.taille <> 1234 or v.type_mime <> 'application/pdf' then raise exception 'ECHEC : fichier mal inscrit %', row_to_json(v); end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d8","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.fichiers_dossier) then raise exception 'ECHEC : un formateur voit les fichiers'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d7","role":"authenticated"}', true);
do $$
begin
  if not exists (select 1 from public.fichiers_dossier) then raise exception 'ECHEC : le bureau ne voit pas les fichiers'; end if;
  begin
    perform public.retirer_fichier_dossier('00000000-0000-4000-8000-00000000f001');
    raise exception 'ECHEC : B retire le fichier rangé par A';
  exception when no_data_found then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d6","role":"authenticated"}', true);
do $$
begin
  if public.retirer_fichier_dossier('00000000-0000-4000-8000-00000000f001') <> '00000000-0000-4000-8000-00000000d6d6/00000000-0000-4000-8000-00000000f001/convention.pdf' then
    raise exception 'ECHEC : chemin rendu';
  end if;
end $$;

select 'ok : fichiers des dossiers vérifiés' as resultat;
rollback;
