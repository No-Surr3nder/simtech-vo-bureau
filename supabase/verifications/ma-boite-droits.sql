-- Vérification de « Ma boîte » (confidentialité), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000f1', 'boi-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f2', 'boi-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f3', 'boi-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000f1', 'boi-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000f2', 'boi-b.test@exemple.fr', 'B', 'Test', 'president', true),
  ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000f3', 'boi-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- A branche sa boîte ; F (formateur) ne peut pas ; B ne peut pas brancher la même adresse.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.brancher_boite('f.test@exemple.fr', 'secret-essai');
    raise exception 'ECHEC : un formateur branche une boîte';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform public.brancher_boite('A.Test@exemple.fr', 'secret-essai');
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Boîte (essai)', null, null, null, null, null, true, false, null)::text, true);
  perform public.enregistrer_contact(null, current_setting('test.client')::uuid, 'Paul', 'Essai', null, 'paul.boite@exemple.fr', null);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation boîte', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000f001', null)::text, true);
  if (select adresse from public.boites) <> 'a.test@exemple.fr' then raise exception 'ECHEC : boîte pas branchée'; end if;
  begin
    perform public.boites_a_relever();
    raise exception 'ECHEC : un membre lit les mots de passe';
  exception when insufficient_privilege then null; end;
  begin
    perform public.acces_boite('00000000-0000-4000-8000-00000000f001');
    raise exception 'ECHEC : un membre lit un accès';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.boites) then raise exception 'ECHEC : B voit la boîte de A'; end if;
  begin
    perform public.brancher_boite('a.test@exemple.fr', 'autre');
    raise exception 'ECHEC : B branche l''adresse de A';
  exception when sqlstate 'BT001' then null; end;
end $$;

-- Le serveur relève : la boîte de A (un mail du contact d'un client : jamais rangé tout seul) et contact@ (le même mail).
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare
  r jsonb;
begin
  if (select count(*) from public.boites_a_relever() where mot_de_passe = 'secret-essai') <> 1 then raise exception 'ECHEC : boîte à relever'; end if;
  r := public.ranger_mails(jsonb_build_array(
    jsonb_build_object('message_id', '<p1@exemple.fr>', 'de_nom', 'Paul Essai', 'de_adresse', 'paul.boite@exemple.fr', 'a', jsonb_build_array('a.test@exemple.fr'),
      'objet', 'Question privée', 'recu_le', now() - interval '1 hour', 'texte', 'Bonjour A', 'uid', 1)
  ), '00000000-0000-4000-8000-00000000f001');
  if (r ->> 'ranges')::int <> 0 then raise exception 'ECHEC : mail perso rangé tout seul'; end if;
  perform public.ranger_mails(jsonb_build_array(
    jsonb_build_object('message_id', '<p1@exemple.fr>', 'de_nom', 'Paul Essai', 'de_adresse', 'paul.boite@exemple.fr', 'objet', 'Question privée',
      'recu_le', now() - interval '1 hour', 'texte', 'Bonjour', 'uid', 1)));
  if (select count(*) from public.mails where message_id = '<p1@exemple.fr>') <> 2 then raise exception 'ECHEC : même mail dans deux boîtes'; end if;
  if exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000f002' and lien like '/boite/%') then
    raise exception 'ECHEC : B prévenu d''un mail de A';
  end if;
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000f001' and lien like '/boite/%') then
    raise exception 'ECHEC : A pas prévenu';
  end if;
  if exists (select 1 from public.journal where objet = 'mails' and apres ->> 'boite' is not null) then raise exception 'ECHEC : boîte perso dans le journal'; end if;
  perform set_config('test.perso', (select id::text from public.mails where message_id = '<p1@exemple.fr>' and boite is not null), true);
end $$;
reset role;
set local role authenticated;

-- B (administrateur) ne voit ni ne touche rien de la boîte de A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$
declare
  v_perso uuid := current_setting('test.perso')::uuid;
begin
  if (select count(*) from public.mails where message_id = '<p1@exemple.fr>') <> 1 then raise exception 'ECHEC : B voit le mail perso de A'; end if;
  if (select count(*) from public.rechercher('Question privée') where sorte = 'mail') <> 1 then raise exception 'ECHEC : B trouve le mail de A'; end if;
  if exists (select 1 from public.releve_de_ma_boite()) then raise exception 'ECHEC : relevé d''une autre boîte'; end if;
  begin
    perform public.regler_mail(v_perso);
    raise exception 'ECHEC : B règle un mail de A';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ranger_mail(v_perso, current_setting('test.dossier')::uuid);
    raise exception 'ECHEC : B partage un mail de A';
  exception when insufficient_privilege then null; end;
  begin
    perform public.noter_reponse(v_perso, '<x@exemple.fr>', 'b.test@exemple.fr', array['paul.boite@exemple.fr'], 'Re', 'x', '[]'::jsonb);
    raise exception 'ECHEC : B répond à la place de A';
  exception when insufficient_privilege then null; end;
end $$;

-- A : règle, partage (le bureau voit cette conversation), répond, en fait une tâche discrète, ne touche pas contact@.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$
declare
  v_perso uuid := current_setting('test.perso')::uuid;
  v_tache uuid;
begin
  if (select count(*) from public.mails where boite is not null) <> 1 then raise exception 'ECHEC : A ne voit pas son mail'; end if;
  v_tache := public.mail_en_tache(v_perso);
  if (select titre from public.taches where id = v_tache) <> 'Répondre à un mail de ma boîte' then raise exception 'ECHEC : la tâche dévoile le mail'; end if;
  perform public.regler_mail(v_perso);
  if (select etat from public.mails where id = v_perso) <> 'traite' then raise exception 'ECHEC : A ne règle pas'; end if;
  if (select etat from public.mails where message_id = '<p1@exemple.fr>' and boite is null) <> 'a_traiter' then raise exception 'ECHEC : contact@ touché'; end if;
  perform public.noter_reponse(v_perso, '<rep-perso@exemple.fr>', 'a.test@exemple.fr', array['paul.boite@exemple.fr'], 'Re: Question privée', 'Réponse.', '[]'::jsonb);
  if (select boite from public.mails where message_id = '<rep-perso@exemple.fr>') <> '00000000-0000-4000-8000-00000000f001' then raise exception 'ECHEC : réponse hors de la boîte'; end if;
  perform public.ranger_mail(v_perso, current_setting('test.dossier')::uuid);
  if exists (select 1 from public.journal where objet = 'mails' and apres ->> 'boite' is not null) then raise exception 'ECHEC : partage dans le journal'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mails where boite is not null) <> 2 then raise exception 'ECHEC : B ne voit pas la conversation partagée'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform public.ranger_mail(current_setting('test.perso')::uuid, null);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mails where boite is not null) then raise exception 'ECHEC : B voit encore après le retrait du partage'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mails) then raise exception 'ECHEC : un formateur voit des mails'; end if;
end $$;

-- A débranche : sa boîte quitte l'appli, son mot de passe est effacé.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform public.debrancher_boite();
  if exists (select 1 from public.boites) or exists (select 1 from public.mails where boite is not null) then raise exception 'ECHEC : boîte pas débranchée'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from vault.secrets where name = 'boite:00000000-0000-4000-8000-00000000f001') then raise exception 'ECHEC : mot de passe resté au coffre'; end if;
end $$;

select 'ok : ma boîte vérifiée' as resultat;
rollback;
