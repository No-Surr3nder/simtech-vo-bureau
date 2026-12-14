-- Vérification des droits sur les tâches, dans une transaction annulée (rien n'est gardé).
-- Trois personnes fictives : deux du bureau, un formateur.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'bureau1.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b2', 'bureau2.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f2', 'formateur2.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-0000000000b1', 'bureau1.test@exemple.fr', 'Un', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-0000000000b2', 'bureau2.test@exemple.fr', 'Deux', 'Test', 'tresorier'),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000f2', 'formateur2.test@exemple.fr', 'Form', 'Test', 'formateur');
set local role authenticated;

-- Le formateur ne crée rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.creer_tache('Interdit');
    raise exception 'ECHEC : le formateur a créé une tâche';
  exception when insufficient_privilege then null; end;
end $$;

-- Le bureau crée : une pour le formateur, une à prendre, une pour l'autre membre.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.formateur', (public.creer_tache('Pour le formateur', null, '00000000-0000-4000-8000-00000000f002', current_date + 3))::text, true);
  perform set_config('test.a_prendre', (public.creer_tache('  À prendre  ', 'Une note'))::text, true);
  perform set_config('test.deux', (public.creer_tache('Pour Deux', null, '00000000-0000-4000-8000-00000000b002'))::text, true);
  if (select titre from public.taches where id = current_setting('test.a_prendre')::uuid) <> 'À prendre' then
    raise exception 'ECHEC : titre non nettoyé';
  end if;
  begin
    insert into public.taches (titre, cree_par) values ('Directe', public.membre_courant_id());
    raise exception 'ECHEC : écriture directe dans la table';
  exception when insufficient_privilege then null; end;
  if not exists (select 1 from public.journal j where j.objet = 'taches' and j.action = 'insert'
                 and j.auteur = '00000000-0000-4000-8000-00000000b001') then
    raise exception 'ECHEC : création non journalisée';
  end if;
end $$;

-- Le formateur voit et fait avancer la sienne, rien d'autre.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.taches) <> 1 then raise exception 'ECHEC : le formateur voit d''autres tâches'; end if;
  if public.changer_etat_tache(current_setting('test.formateur')::uuid, 'en_cours') <> 'a_faire' then
    raise exception 'ECHEC : état d''avant non rendu';
  end if;
  perform public.ajouter_mot_tache(current_setting('test.formateur')::uuid, 'C''est parti');
  begin
    perform public.changer_etat_tache(current_setting('test.deux')::uuid, 'fini');
    raise exception 'ECHEC : le formateur a fini la tâche d''un autre';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ajouter_mot_tache(current_setting('test.deux')::uuid, 'Intrus');
    raise exception 'ECHEC : le formateur a écrit sur la tâche d''un autre';
  exception when insufficient_privilege then null; end;
  begin
    perform public.prendre_tache(current_setting('test.a_prendre')::uuid);
    raise exception 'ECHEC : le formateur a pris une tâche du bureau';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.journal) <> 0 then raise exception 'ECHEC : le formateur lit le journal'; end if;
end $$;

-- « Je prends » : le premier gagne, le second est refusé.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin
  perform public.prendre_tache(current_setting('test.a_prendre')::uuid);
  if (select responsable from public.taches where id = current_setting('test.a_prendre')::uuid) <> '00000000-0000-4000-8000-00000000b002' then
    raise exception 'ECHEC : la tâche n''est pas prise';
  end if;
  if (select count(*) from public.taches_mots) <> 1 then raise exception 'ECHEC : le bureau ne voit pas le mot du formateur'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.prendre_tache(current_setting('test.a_prendre')::uuid);
    raise exception 'ECHEC : une tâche déjà prise a été reprise';
  exception when sqlstate 'BT001' then null; end;

  -- Fini puis rouvert : la date de fin suit.
  perform public.changer_etat_tache(current_setting('test.deux')::uuid, 'fini');
  if (select fini_le from public.taches where id = current_setting('test.deux')::uuid) is null then
    raise exception 'ECHEC : pas de date de fin';
  end if;
  perform public.changer_etat_tache(current_setting('test.deux')::uuid, 'en_cours');
  if (select fini_le from public.taches where id = current_setting('test.deux')::uuid) is not null then
    raise exception 'ECHEC : date de fin gardée après réouverture';
  end if;

  -- Remise à prendre : elle revient « à faire ».
  perform public.modifier_tache(current_setting('test.deux')::uuid, 'Pour personne', '', null, null);
  if (select etat::text || coalesce(note, '-') from public.taches where id = current_setting('test.deux')::uuid) <> 'a_faire-' then
    raise exception 'ECHEC : remise à prendre incomplète';
  end if;
  begin
    perform public.modifier_tache(current_setting('test.deux')::uuid, 'X', null, gen_random_uuid(), null);
    raise exception 'ECHEC : tâche confiée à un inconnu';
  exception when invalid_parameter_value then null; end;
end $$;
select 'ok : droits des tâches vérifiés' as resultat;
rollback;
