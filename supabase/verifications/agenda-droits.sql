-- Vérification des droits sur l'agenda, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'agenda1.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'agenda2.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'agenda-form.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-0000000000c1', 'agenda1.test@exemple.fr', 'Un', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-0000000000c2', 'agenda2.test@exemple.fr', 'Deux', 'Test', 'tresorier'),
  ('00000000-0000-4000-8000-00000000c003', '00000000-0000-4000-8000-0000000000c3', 'agenda-form.test@exemple.fr', 'Form', 'Test', 'formateur');
set local role authenticated;

-- Le bureau crée une réunion et une absence ; le titre d'une absence vient du prénom.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.reunion', public.enregistrer_evenement(null, 'reunion', 'Réunion du bureau', current_date + 4, null, '20:30', '22:00', 'En visio', null, false, null)::text, true);
  perform set_config('test.absence', public.enregistrer_evenement(null, 'absence', null, current_date + 7, current_date + 20, null, null, null, null, true, '00000000-0000-4000-8000-00000000c002')::text, true);
  if (select titre || '/' || a_confirmer::text from public.evenements where id = current_setting('test.absence')::uuid) <> 'Deux absent/false' then
    raise exception 'ECHEC : absence mal enregistrée';
  end if;
  begin
    perform public.enregistrer_evenement(null, 'reunion', 'Trop tard', current_date, null, '20:00', '19:00', null, null, false, null);
    raise exception 'ECHEC : fin avant le début acceptée';
  exception when check_violation then null; end;
  begin
    insert into public.evenements (sorte, titre, jour, cree_par) values ('reunion', 'Directe', current_date, public.membre_courant_id());
    raise exception 'ECHEC : écriture directe dans la table';
  exception when insufficient_privilege then null; end;
  perform public.repondre_presence(current_setting('test.reunion')::uuid, true);
  begin
    perform public.repondre_presence(current_setting('test.absence')::uuid, true);
    raise exception 'ECHEC : réponse à une absence';
  exception when no_data_found then null; end;
  perform set_config('test.jeton', public.creer_lien_calendrier(), true);
  perform public.annuler_evenement(current_setting('test.reunion')::uuid, true);
  if (select annule_le from public.evenements where id = current_setting('test.reunion')::uuid) is null then
    raise exception 'ECHEC : annulation non notée';
  end if;
  perform public.annuler_evenement(current_setting('test.reunion')::uuid, false);
end $$;

-- L'autre membre ne voit pas le jeton du premier ; le formateur ne voit pas l'agenda.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.calendriers) <> 0 then raise exception 'ECHEC : jeton d''un autre visible'; end if;
  if (select count(*) from public.presences) < 1 then raise exception 'ECHEC : le bureau ne voit pas qui vient'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.evenements) <> 0 then raise exception 'ECHEC : le formateur voit l''agenda'; end if;
  begin
    perform public.creer_lien_calendrier();
    raise exception 'ECHEC : lien de calendrier pour un formateur';
  exception when insufficient_privilege then null; end;
end $$;

-- Sans session : le bon jeton ouvre le flux, un faux jeton ne donne rien.
reset role;
set local role anon;
do $$ begin
  if (select count(*) from public.flux_calendrier(current_setting('test.jeton'))) < 2 then raise exception 'ECHEC : flux vide avec le bon jeton'; end if;
  if (select count(*) from public.flux_calendrier(repeat('0', 48))) <> 0 then raise exception 'ECHEC : flux ouvert par un faux jeton'; end if;
  begin
    perform count(*) from public.evenements;
    raise exception 'ECHEC : un visiteur lit l''agenda';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : droits de l''agenda vérifiés' as resultat;
rollback;
