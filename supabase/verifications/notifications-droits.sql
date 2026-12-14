-- Vérification des notifications, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000f1', 'notif-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f2', 'notif-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f3', 'notif-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000f1', 'notif-a.test@exemple.fr', 'A', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000f2', 'notif-b.test@exemple.fr', 'B', 'Test', 'tresorier'),
  ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000f3', 'notif-f.test@exemple.fr', 'F', 'Test', 'formateur');
set local role authenticated;

-- A confie une tâche à B, en laisse une à prendre, écrit deux fois dans Général,
-- ajoute une réunion demain et ouvre une discussion avec le formateur.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.t1', public.creer_tache('Tâche confiée', null, '00000000-0000-4000-8000-00000000f002', null)::text, true);
  perform set_config('test.t2', public.creer_tache('Tâche à prendre', null, null, null)::text, true);
  perform set_config('test.general', (select id::text from public.fils where general), true);
  perform public.envoyer_message(current_setting('test.general')::uuid, 'Premier');
  perform public.envoyer_message(current_setting('test.general')::uuid, 'Second');
  perform set_config('test.reunion', public.enregistrer_evenement(null, 'reunion', 'Réunion test', ((now() at time zone 'Europe/Paris')::date + 1), null, '18:00', null, null, null, false, null)::text, true);
  perform set_config('test.fil', public.creer_fil('Session test', array['00000000-0000-4000-8000-00000000f003']::uuid[])::text, true);
  perform public.envoyer_message(current_setting('test.fil')::uuid, 'Bonjour');
  if exists (select 1 from public.notifications) then raise exception 'ECHEC : l''auteur reçoit ses propres notifications'; end if;
end $$;

-- B : sa tâche, celle à prendre, Général regroupé, la réunion. Rien d'autre, rien des autres.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.notifications) <> 4 then raise exception 'ECHEC : B a % notifications au lieu de 4', (select count(*) from public.notifications); end if;
  if exists (select 1 from public.notifications where membre <> '00000000-0000-4000-8000-00000000f002') then raise exception 'ECHEC : B voit les notifications des autres'; end if;
  if (select titre from public.notifications where lien = '/taches/' || current_setting('test.t1')) <> 'A t’a confié une tâche' then raise exception 'ECHEC : tâche confiée'; end if;
  if (select nombre from public.notifications where regroupement = 'fil:' || current_setting('test.general')) <> 2 then raise exception 'ECHEC : messages non regroupés'; end if;
  if not exists (select 1 from public.notifications where lien = '/agenda/' || current_setting('test.reunion') and titre = 'Nouvelle réunion') then raise exception 'ECHEC : nouvelle réunion'; end if;
  -- Lire Général lit sa notification ; « marquer lu » ne touche que la sienne.
  perform public.marquer_lu(current_setting('test.general')::uuid);
  if exists (select 1 from public.notifications where regroupement = 'fil:' || current_setting('test.general') and lu_le is null) then raise exception 'ECHEC : lecture du fil'; end if;
  perform public.marquer_notifications_lues(array[(select id from public.notifications where lien = '/taches/' || current_setting('test.t1'))]);
  if (select count(*) from public.notifications where lu_le is null) <> 2 then raise exception 'ECHEC : marquer lu'; end if;
  -- B finit la tâche : A, qui l'a créée, sera prévenu.
  perform public.changer_etat_tache(current_setting('test.t1')::uuid, 'fini');
  perform public.enregistrer_abonnement('https://fcm.googleapis.com/fcm/send/essai-b', 'cle-b', 'auth-b', 'Test B');
  begin
    perform public.enregistrer_abonnement('https://exemple.fr/pas-un-service', 'cle', 'auth', 'Intrus');
    raise exception 'ECHEC : adresse hors service de notification acceptée';
  exception when check_violation then null; end;
  begin
    insert into public.notifications (membre, categorie, titre, lien) values ('00000000-0000-4000-8000-00000000f001', 'taches', 'Fausse', '/');
    raise exception 'ECHEC : écriture directe';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.notifications_a_pousser();
    raise exception 'ECHEC : B lit la file d''envoi';
  exception when insufficient_privilege then null; end;
  begin
    perform public.generer_rappels();
    raise exception 'ECHEC : B génère les rappels';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.secrets_serveur;
    raise exception 'ECHEC : B lit les secrets du serveur';
  exception when insufficient_privilege then null; end;
end $$;

-- Le formateur : seulement sa discussion. Il coupe les messages sur son téléphone.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.notifications) <> 1 or (select lien from public.notifications) <> '/messages/' || current_setting('test.fil') then
    raise exception 'ECHEC : notifications du formateur';
  end if;
  perform public.regler_notifications('{"messages": false}', true);
  perform public.enregistrer_abonnement('https://web.push.apple.com/essai-f', 'cle-f', 'auth-f', 'Test F');
  if (select count(*) from public.abonnements_push) <> 1 then raise exception 'ECHEC : appareils du formateur'; end if;
  if (select (telephone ->> 'taches')::boolean from public.preferences_notifications) is not true then raise exception 'ECHEC : réglage par défaut'; end if;
end $$;

-- A : prévenu que B a fini ; il ne voit pas les appareils des autres.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where titre = 'B a fini une tâche') then raise exception 'ECHEC : tâche finie'; end if;
  if exists (select 1 from public.abonnements_push) then raise exception 'ECHEC : A voit les appareils des autres'; end if;
  perform public.retirer_abonnement('https://fcm.googleapis.com/fcm/send/essai-b');
  perform public.ajouter_mot_tache(current_setting('test.t1')::uuid, 'Merci');
end $$;

-- Le serveur : la file d'envoi respecte les réglages ; les rappels de demain, une seule fois.
reset role;
set local role service_role;
do $$
declare
  v_b uuid := '00000000-0000-4000-8000-00000000f002';
begin
  if (select count(*) from public.abonnements_push where membre = v_b) <> 1 then raise exception 'ECHEC : A a retiré l''appareil de B'; end if;
  if not exists (select 1 from public.notifications_a_pousser() where endpoint = 'https://fcm.googleapis.com/fcm/send/essai-b') then raise exception 'ECHEC : rien à envoyer à B'; end if;
  if exists (select 1 from public.notifications_a_pousser() where endpoint = 'https://fcm.googleapis.com/fcm/send/essai-b' and lien = '/taches/' || current_setting('test.t1') and regroupement is null) then raise exception 'ECHEC : une notification lue part encore'; end if;
  if exists (select 1 from public.notifications_a_pousser() where endpoint = 'https://web.push.apple.com/essai-f') then raise exception 'ECHEC : messages coupés mais envoyés'; end if;
  perform public.marquer_poussees(array(select notification from public.notifications_a_pousser() where endpoint = 'https://fcm.googleapis.com/fcm/send/essai-b'));
  if exists (select 1 from public.notifications_a_pousser() where endpoint = 'https://fcm.googleapis.com/fcm/send/essai-b') then raise exception 'ECHEC : envoi noté'; end if;
end $$;

-- Un deuxième mot : la notification regroupée repart (le téléphone remplacera la première).
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
select public.ajouter_mot_tache(current_setting('test.t1')::uuid, 'Encore merci');
reset role;
set local role service_role;
do $$ begin
  if not exists (select 1 from public.notifications_a_pousser() where endpoint = 'https://fcm.googleapis.com/fcm/send/essai-b' and regroupement = 'mot:' || current_setting('test.t1') and nombre = 2) then
    raise exception 'ECHEC : notification regroupée non renvoyée';
  end if;
  perform public.generer_rappels();
  if (select count(*) from public.notifications where regroupement = 'rappel:' || current_setting('test.reunion') || ':' || ((now() at time zone 'Europe/Paris')::date + 1)
      and membre in ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-00000000f003')) <> 2 then
    raise exception 'ECHEC : rappels de la réunion';
  end if;
  perform public.generer_rappels();
  if (select count(*) from public.notifications where regroupement like 'rappel:' || current_setting('test.reunion') || '%') <>
     (select count(*) from public.membres where actif and role <> 'formateur') then
    raise exception 'ECHEC : rappels en double';
  end if;
end $$;
select 'ok : notifications vérifiées' as resultat;
rollback;
