-- Vérification de la recherche, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'cherche-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'cherche-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'cherche-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-0000000000c1', 'cherche-a.test@exemple.fr', 'Aurélie', 'Essai', 'secretaire'),
  ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-0000000000c2', 'cherche-b.test@exemple.fr', 'Bastien', 'Essai', 'tresorier'),
  ('00000000-0000-4000-8000-00000000c003', '00000000-0000-4000-8000-0000000000c3', 'cherche-f.test@exemple.fr', 'Fanny', 'Essai', 'formateur');
set local role authenticated;

-- A crée une tâche, une réunion, un message dans Général et une discussion avec B seulement.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$ begin
  perform public.creer_tache('Préparer le dossier zèbre', 'Relancer la préfecture', null, null);
  perform public.enregistrer_evenement(null, 'reunion', 'Réunion zèbre', current_date + 3, null, '18:00', null, 'Salle Écureuil', null, false, null);
  perform public.envoyer_message((select id from public.fils where general), 'Le zèbre est prêt');
  perform set_config('test.fil', public.creer_fil('Secret zèbre', array['00000000-0000-4000-8000-00000000c002']::uuid[])::text, true);
  perform public.envoyer_message(current_setting('test.fil')::uuid, 'Mot caché zèbre');
  -- Sans accents ni majuscules, tous les mots.
  if (select count(*) from public.rechercher('ZEBRE prefecture') where sorte = 'tache') <> 1 then raise exception 'ECHEC : accents ou plusieurs mots'; end if;
  if (select count(*) from public.rechercher('ecureuil') where sorte = 'evenement') <> 1 then raise exception 'ECHEC : lieu'; end if;
  if (select count(*) from public.rechercher('zebre') where sorte = 'message') <> 2 then raise exception 'ECHEC : messages de A'; end if;
  if exists (select 1 from public.rechercher('z')) then raise exception 'ECHEC : un seul caractère'; end if;
  if exists (select 1 from public.rechercher('%')) then raise exception 'ECHEC : joker'; end if;
  if (select count(*) from public.rechercher('aurelie essai') where sorte = 'membre') <> 1 then raise exception 'ECHEC : membre'; end if;
end $$;

-- B trouve la discussion où il est.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.rechercher('zebre') where sorte = 'discussion') <> 1 then raise exception 'ECHEC : discussion de B'; end if;
end $$;

-- Le formateur ne trouve rien de ce qu'il ne voit pas.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.rechercher('zebre')) then raise exception 'ECHEC : le formateur trouve ce qu''il ne voit pas'; end if;
  if exists (select 1 from public.rechercher('aurelie')) then raise exception 'ECHEC : le formateur trouve les membres'; end if;
end $$;

-- Sans connexion : rien.
reset role;
set local role anon;
do $$ begin
  begin
    perform * from public.rechercher('zebre');
    raise exception 'ECHEC : recherche sans connexion';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : recherche vérifiée' as resultat;
rollback;
