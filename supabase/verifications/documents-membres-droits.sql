-- Vérification des documents officiels et du téléphone des membres, dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'doc-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e2', 'doc-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e3', 'doc-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e1', 'doc-a.test@exemple.fr', 'A', 'Test', 'secretaire', true),
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-0000000000e2', 'doc-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000e003', '00000000-0000-4000-8000-0000000000e3', 'doc-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
set local role authenticated;

-- B (bureau) dépose et inscrit un compte rendu ; il ne le retire pas (administrateurs seuls).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
do $$ begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('documents', '00000000-0000-4000-8000-00000000c101/cr-reunion.pdf', auth.uid()::text, '{"size": 3000, "mimetype": "application/pdf"}');
  perform public.ajouter_document('00000000-0000-4000-8000-00000000c101', '00000000-0000-4000-8000-00000000c101/cr-reunion.pdf', 'CR réunion', 'compte_rendu', '2026-12-01');
  if (select taille from public.documents) <> 3000 then raise exception 'ECHEC : document mal inscrit'; end if;
  begin
    perform public.retirer_document('00000000-0000-4000-8000-00000000c101');
    raise exception 'ECHEC : B retire un document';
  exception when insufficient_privilege then null; end;
  -- Son téléphone : il le corrige ; pas celui d'un autre, ni un téléphone mal écrit.
  update public.membres set telephone = '06 00 00 00 00' where id = '00000000-0000-4000-8000-00000000e002';
  update public.membres set telephone = '06 11 11 11 11' where id = '00000000-0000-4000-8000-00000000e001';
  begin
    update public.membres set telephone = 'appelle-moi' where id = '00000000-0000-4000-8000-00000000e002';
    raise exception 'ECHEC : téléphone mal écrit accepté';
  exception when check_violation then null; end;
  begin
    update public.membres set role = 'president' where id = '00000000-0000-4000-8000-00000000e002';
    raise exception 'ECHEC : B change son rôle';
  exception when insufficient_privilege then null; end;
end $$;

-- F (formateur) : aucun document, aucun fichier, aucun dépôt ; il voit le téléphone de son équipe seulement.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.documents) or exists (select 1 from storage.objects where bucket_id = 'documents') then
    raise exception 'ECHEC : F voit les documents';
  end if;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('documents', '00000000-0000-4000-8000-00000000c102/x.pdf', auth.uid()::text);
    raise exception 'ECHEC : F dépose un document';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.membres) <> 1 then raise exception 'ECHEC : F voit l''annuaire du bureau'; end if;
end $$;

-- A (administrateur) : le téléphone de A n'a pas bougé (B ne pouvait pas) ; A retire le document.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  if (select telephone from public.membres where id = '00000000-0000-4000-8000-00000000e001') is not null then
    raise exception 'ECHEC : B a changé le téléphone de A';
  end if;
  if (select telephone from public.membres where id = '00000000-0000-4000-8000-00000000e002') <> '06 00 00 00 00' then
    raise exception 'ECHEC : téléphone de B';
  end if;
  if public.retirer_document('00000000-0000-4000-8000-00000000c101') <> '00000000-0000-4000-8000-00000000c101/cr-reunion.pdf' then
    raise exception 'ECHEC : retrait du document';
  end if;
end $$;

select 'ok : documents et membres vérifiés' as resultat;
rollback;
