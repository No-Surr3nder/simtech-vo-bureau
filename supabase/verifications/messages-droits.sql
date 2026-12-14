-- Vérification des droits sur les messages, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'msg-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e2', 'msg-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e3', 'msg-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e1', 'msg-a.test@exemple.fr', 'A', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-0000000000e2', 'msg-b.test@exemple.fr', 'B', 'Test', 'tresorier'),
  ('00000000-0000-4000-8000-00000000e003', '00000000-0000-4000-8000-0000000000e3', 'msg-f.test@exemple.fr', 'F', 'Test', 'formateur');
set local role authenticated;

-- A ouvre une discussion avec le formateur, et écrit dans Général.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.fil', public.creer_fil('Session test', array['00000000-0000-4000-8000-00000000e003']::uuid[])::text, true);
  perform set_config('test.general', (select id::text from public.fils where general), true);
  perform public.envoyer_message(current_setting('test.general')::uuid, 'Bonjour le bureau');
  if (select count(*) from public.fils_membres where fil = current_setting('test.fil')::uuid) <> 2 then raise exception 'ECHEC : membres de la discussion'; end if;
  begin
    insert into public.messages (fil, auteur, texte) values (current_setting('test.fil')::uuid, public.membre_courant_id(), 'Direct');
    raise exception 'ECHEC : écriture directe';
  exception when insufficient_privilege then null; end;
end $$;

-- Le formateur voit sa discussion, pas Général ; il y écrit ; il ne crée rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.fils) <> 1 then raise exception 'ECHEC : le formateur voit d''autres discussions'; end if;
  if (select count(*) from public.messages where fil = current_setting('test.general')::uuid) <> 0 then raise exception 'ECHEC : le formateur lit Général'; end if;
  perform public.envoyer_message(current_setting('test.fil')::uuid, 'Bien reçu');
  begin
    perform public.envoyer_message(current_setting('test.general')::uuid, 'Intrus');
    raise exception 'ECHEC : le formateur écrit dans Général';
  exception when insufficient_privilege then null; end;
  begin
    perform public.creer_fil('Interdit', null);
    raise exception 'ECHEC : le formateur crée une discussion';
  exception when insufficient_privilege then null; end;
  -- Il connaît le prénom de ceux qui lui écrivent, pas des autres.
  if (select string_agg(prenom, ',' order by prenom) from public.prenoms_de_mes_fils() where prenom in ('A', 'B', 'F')) <> 'A,F' then
    raise exception 'ECHEC : prénoms visibles par le formateur';
  end if;
end $$;

-- B voit Général et ses non-lus, mais pas la discussion choisie.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.fils where id = current_setting('test.fil')::uuid) then raise exception 'ECHEC : B voit la discussion choisie'; end if;
  if exists (select 1 from public.messages where fil = current_setting('test.fil')::uuid) then raise exception 'ECHEC : B lit la discussion choisie'; end if;
  if (select nombre from public.non_lus() where fil = current_setting('test.general')::uuid) <> 1 then raise exception 'ECHEC : non-lu de Général'; end if;
  perform public.marquer_lu(current_setting('test.general')::uuid);
  if exists (select 1 from public.non_lus() where fil = current_setting('test.general')::uuid) then raise exception 'ECHEC : lecture non notée'; end if;
  begin
    perform public.envoyer_message(current_setting('test.fil')::uuid, 'Intrus');
    raise exception 'ECHEC : B écrit dans la discussion choisie';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ajouter_au_fil(current_setting('test.fil')::uuid, array['00000000-0000-4000-8000-00000000e002']::uuid[]);
    raise exception 'ECHEC : B s''ajoute à une discussion';
  exception when insufficient_privilege then null; end;
end $$;

-- A a un non-lu (le message du formateur) ; il ne voit pas les lectures des autres.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  if (select nombre from public.non_lus() where fil = current_setting('test.fil')::uuid) <> 1 then raise exception 'ECHEC : non-lu de la discussion choisie'; end if;
  if (select count(*) from public.lectures where membre <> public.membre_courant_id()) <> 0 then raise exception 'ECHEC : lectures des autres visibles'; end if;
end $$;
select 'ok : droits des messages vérifiés' as resultat;
rollback;
