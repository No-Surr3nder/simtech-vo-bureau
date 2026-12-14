-- Vérification des dossiers à deux (second membre : mêmes droits, premier avis possible), du grade
-- d'un contact et de la suppression des essais (administrateur seul, jamais avec une pièce
-- numérotée), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000f1', 'bin-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f2', 'bin-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f3', 'bin-c.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f4', 'bin-adm.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000f1', 'bin-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000f2', 'bin-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000f3', 'bin-c.test@exemple.fr', 'C', 'Test', 'membre_bureau', false),
  ('00000000-0000-4000-8000-00000000f004', '00000000-0000-4000-8000-0000000000f4', 'bin-adm.test@exemple.fr', 'Adm', 'Test', 'president', true);
set local role authenticated;

-- A : client avec un contact gradé, dossier ; B en second.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Binôme (essai)', null, '1 rue de l''Essai', '00000', 'Exempleville', '12345678900012', true, true, null)::text, true);
  perform public.enregistrer_contact(null, current_setting('test.client')::uuid, 'Paul', 'Essai', 'Chef de groupement', 'paul.binome@exemple.fr', null, 'Commandant');
  if (select grade from public.contacts where email = 'paul.binome@exemple.fr') <> 'Commandant' then raise exception 'ECHEC : grade du contact'; end if;
  -- L'ancienne forme (sans grade) marche toujours.
  perform public.enregistrer_contact(null, current_setting('test.client')::uuid, null, 'Sans grade', null, null, null);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000f001', null)::text, true);
  begin
    perform public.choisir_binome(current_setting('test.dossier')::uuid, '00000000-0000-4000-8000-00000000f001');
    raise exception 'ECHEC : le responsable en second';
  exception when sqlstate '22023' then null; end;
  perform public.choisir_binome(current_setting('test.dossier')::uuid, '00000000-0000-4000-8000-00000000f002');
  perform set_config('test.devis', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
end $$;

-- B (second) : prépare le devis et donne le premier avis ; C ne peut rien sur le dossier.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000f002' and titre like '%en second%') then
    raise exception 'ECHEC : B pas prévenu';
  end if;
  perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation CA', 60::smallint, false, null, '[{"code":"FORM-CA","stagiaires":8,"jours":3}]'::jsonb);
  perform public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'devis');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'formation');
    raise exception 'ECHEC : C fait avancer le dossier';
  exception when insufficient_privilege then null; end;
  begin
    perform public.supprimer_dossier(current_setting('test.dossier')::uuid);
    raise exception 'ECHEC : C supprime un dossier';
  exception when insufficient_privilege then null; end;
end $$;

-- A passe le dossier à B : ils échangent leur place.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform public.passer_dossier(current_setting('test.dossier')::uuid, '00000000-0000-4000-8000-00000000f002');
  if (select responsable from public.dossiers where id = current_setting('test.dossier')::uuid) <> '00000000-0000-4000-8000-00000000f002'
     or (select binome from public.dossiers where id = current_setting('test.dossier')::uuid) <> '00000000-0000-4000-8000-00000000f001' then
    raise exception 'ECHEC : échange responsable / second';
  end if;
end $$;

-- L'administrateur : supprime un client d'essai (dossier, devis en brouillon, contacts).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f4","role":"authenticated"}', true);
do $$ begin
  if public.supprimer_client(current_setting('test.client')::uuid) <> 1 then raise exception 'ECHEC : dossiers supprimés'; end if;
  if exists (select 1 from public.clients where id = current_setting('test.client')::uuid)
     or exists (select 1 from public.contacts where client = current_setting('test.client')::uuid)
     or exists (select 1 from public.devis where id = current_setting('test.devis')::uuid) then
    raise exception 'ECHEC : client pas supprimé en entier';
  end if;
end $$;

-- Un client avec un devis numéroté : il ne se supprime pas.
do $$ begin
  perform set_config('test.client2', public.enregistrer_client(null, 'SDIS Pièce (essai)', null, null, null, null, null, true, true, null)::text, true);
  perform set_config('test.dossier2', public.creer_dossier('affaire', 'Formation', current_setting('test.client2')::uuid, '00000000-0000-4000-8000-00000000f004', null)::text, true);
  perform set_config('test.devis2', public.creer_devis(current_setting('test.dossier2')::uuid)::text, true);
end $$;
reset role;
update public.devis set numero = 'D-1999-001', statut = 'valide' where id = current_setting('test.devis2')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f4","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.supprimer_client(current_setting('test.client2')::uuid);
    raise exception 'ECHEC : client avec pièce numérotée supprimé';
  exception when sqlstate 'BT007' then null; end;
  begin
    perform public.supprimer_dossier(current_setting('test.dossier2')::uuid);
    raise exception 'ECHEC : dossier avec pièce numérotée supprimé';
  exception when sqlstate 'BT007' then null; end;
end $$;

select 'ok : dossiers à deux, grade et suppression vérifiés' as resultat;
rollback;
