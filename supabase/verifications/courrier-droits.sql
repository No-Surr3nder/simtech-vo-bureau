-- Vérification du courrier (rangement par le serveur, gestes du bureau, rien pour les formateurs),
-- dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'cou-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'cou-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'cou-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-0000000000c1', 'cou-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-0000000000c2', 'cou-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000c003', '00000000-0000-4000-8000-0000000000c3', 'cou-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- A : un client, son contact, un dossier dont A est responsable.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Courrier (essai)', null, null, null, null, null, true, false, null)::text, true);
  perform public.enregistrer_contact(null, current_setting('test.client')::uuid, 'Paul', 'Essai', null, 'paul.essai@exemple.fr', null);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000c001', null)::text, true);
  -- Personne ne range des mails à la place du serveur.
  begin
    perform public.ranger_mails('[]'::jsonb);
    raise exception 'ECHEC : un membre range des mails';
  exception when insufficient_privilege then null; end;
  begin
    perform public.jeton_courrier_valide('x');
    raise exception 'ECHEC : un membre teste le jeton';
  exception when insufficient_privilege then null; end;
end $$;

-- Le serveur range un lot.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare
  r jsonb;
begin
  r := public.ranger_mails(jsonb_build_array(
    jsonb_build_object('message_id', '<m1@exemple.fr>', 'fil', '<m1@exemple.fr>', 'de_nom', 'Paul Essai', 'de_adresse', 'paul.essai@exemple.fr',
      'a', jsonb_build_array('contact@exemple.fr'), 'objet', 'Demande de formation', 'recu_le', now() - interval '1 hour', 'texte', 'Bonjour, …', 'uid', 1),
    jsonb_build_object('message_id', '<pub@exemple.fr>', 'de_adresse', 'promo@exemple.fr', 'objet', 'Promo', 'recu_le', now(), 'publicite', true, 'uid', 2),
    jsonb_build_object('message_id', '<vieux@exemple.fr>', 'de_adresse', 'inconnu@exemple.fr', 'objet', 'Ancien', 'recu_le', now() - interval '30 days', 'uid', 3),
    jsonb_build_object('message_id', '<inconnu@exemple.fr>', 'de_adresse', 'inconnu@exemple.fr', 'objet', 'Question', 'recu_le', now() - interval '10 minutes', 'uid', 4)
  ));
  if (r ->> 'ajoutes')::int <> 4 or (r ->> 'ranges')::int <> 1 then raise exception 'ECHEC : lot rangé %', r; end if;
  -- Le même lot une seconde fois : rien de neuf.
  r := public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<m1@exemple.fr>', 'de_adresse', 'paul.essai@exemple.fr', 'recu_le', now())));
  if (r ->> 'ajoutes')::int <> 0 then raise exception 'ECHEC : mail ajouté deux fois'; end if;
  if (select dossier from public.mails where message_id = '<m1@exemple.fr>') is distinct from current_setting('test.dossier')::uuid then
    raise exception 'ECHEC : mail du contact pas rangé dans son dossier';
  end if;
  if (select etat from public.mails where message_id = '<pub@exemple.fr>') <> 'ignore' then raise exception 'ECHEC : publicité à traiter'; end if;
  if (select etat from public.mails where message_id = '<vieux@exemple.fr>') <> 'traite' then raise exception 'ECHEC : vieux mail à traiter'; end if;
  -- Notifications : le responsable du dossier pour m1 ; A et B pour le mail inconnu ; personne pour la publicité ; jamais F.
  if (select count(*) from public.notifications where categorie = 'courrier' and membre = '00000000-0000-4000-8000-00000000c001') <> 2
     or (select count(*) from public.notifications where categorie = 'courrier' and membre = '00000000-0000-4000-8000-00000000c002') <> 1
     or exists (select 1 from public.notifications where categorie = 'courrier' and membre = '00000000-0000-4000-8000-00000000c003') then
    raise exception 'ECHEC : notifications du courrier';
  end if;
  -- Le journal note le mail sans recopier son texte.
  if exists (select 1 from public.journal where objet = 'mails' and apres ? 'texte') then raise exception 'ECHEC : texte dans le journal'; end if;
  if public.jeton_courrier_valide('0000000000000000000000000000000000000000000000000000000000000000') then raise exception 'ECHEC : faux jeton accepté'; end if;
end $$;
reset role;
set local role authenticated;

-- A prend le mail inconnu ; B ne peut pas le prendre ni le lâcher à sa place ; A le règle, le rouvre, le met en tâche.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.mail', (select id::text from public.mails where message_id = '<inconnu@exemple.fr>'), true);
  if (select count(*) from public.mails where message_id like '<%@exemple.fr>') <> 4 then raise exception 'ECHEC : A ne voit pas les mails'; end if;
  perform public.prendre_mail(current_setting('test.mail')::uuid);
  if (select pris_par from public.mails where id = current_setting('test.mail')::uuid) <> '00000000-0000-4000-8000-00000000c001' then
    raise exception 'ECHEC : A n''a pas pris le mail';
  end if;
  if not exists (select 1 from public.rechercher('Question') where sorte = 'mail') then raise exception 'ECHEC : mail introuvable'; end if;
  if exists (select 1 from public.rechercher('Promo') where sorte = 'mail') then raise exception 'ECHEC : publicité dans la recherche'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.prendre_mail(current_setting('test.mail')::uuid);
    raise exception 'ECHEC : B prend un mail déjà pris';
  exception when sqlstate 'BT001' then null; end;
  perform public.lacher_mail(current_setting('test.mail')::uuid);
  if (select etat from public.mails where id = current_setting('test.mail')::uuid) <> 'en_cours' then raise exception 'ECHEC : B lâche le mail de A'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$
declare
  v_tache uuid;
begin
  perform public.regler_mail(current_setting('test.mail')::uuid);
  if (select etat from public.mails where id = current_setting('test.mail')::uuid) <> 'traite' then raise exception 'ECHEC : mail pas réglé'; end if;
  perform public.rouvrir_mail(current_setting('test.mail')::uuid);
  perform public.ranger_mail(current_setting('test.mail')::uuid, current_setting('test.dossier')::uuid);
  v_tache := public.mail_en_tache(current_setting('test.mail')::uuid);
  if (select dossier from public.taches where id = v_tache) is distinct from current_setting('test.dossier')::uuid
     or (select etat from public.mails where id = current_setting('test.mail')::uuid) <> 'en_cours' then
    raise exception 'ECHEC : mail en tâche';
  end if;
end $$;

-- Une réponse partie dans le fil de m1 : m1 est réglé.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ begin
  perform public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<r1@exemple.fr>', 'fil', '<m1@exemple.fr>', 'sortant', true,
    'de_adresse', 'contact@exemple.fr', 'a', jsonb_build_array('paul.essai@exemple.fr'), 'objet', 'Re: Demande de formation', 'recu_le', now(), 'uid', 5)));
  if (select etat from public.mails where message_id = '<m1@exemple.fr>') <> 'traite' then raise exception 'ECHEC : réponse sans effet'; end if;
  -- La réponse (dossier des envoyés) relevée avant le mail auquel elle répond : le mail arrive réglé.
  perform public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<r2@exemple.fr>', 'fil', '<q2@exemple.fr>', 'sortant', true,
    'de_adresse', 'contact@exemple.fr', 'a', jsonb_build_array('paul.essai@exemple.fr'), 'objet', 'Re: Autre question', 'recu_le', now(), 'uid', 6)));
  perform public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<q2@exemple.fr>', 'de_adresse', 'paul.essai@exemple.fr',
    'objet', 'Autre question', 'recu_le', now() - interval '1 hour', 'uid', 7)));
  if (select etat from public.mails where message_id = '<q2@exemple.fr>') <> 'traite' then raise exception 'ECHEC : mail déjà répondu à traiter'; end if;
end $$;
reset role;
set local role authenticated;

-- F : ne voit rien, ne fait rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mails) then raise exception 'ECHEC : un formateur voit les mails'; end if;
  if exists (select 1 from public.dernier_releve()) then raise exception 'ECHEC : un formateur voit le relevé'; end if;
  begin
    perform public.prendre_mail(current_setting('test.mail')::uuid);
    raise exception 'ECHEC : un formateur prend un mail';
  exception when insufficient_privilege then null; end;
end $$;

select 'ok : courrier vérifié' as resultat;
rollback;
