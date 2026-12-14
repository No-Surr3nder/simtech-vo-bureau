-- Vérification des droits sur le déplacement, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000d1', 'dep-admin.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d2', 'dep-bureau.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d3', 'dep-form.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-0000000000d1', 'dep-admin.test@exemple.fr', 'Admin', 'Test', 'president', true),
  ('00000000-0000-4000-8000-00000000d002', '00000000-0000-4000-8000-0000000000d2', 'dep-bureau.test@exemple.fr', 'Bureau', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000d003', '00000000-0000-4000-8000-0000000000d3', 'dep-form.test@exemple.fr', 'Form', 'Test', 'formateur', false);
set local role authenticated;

-- Le bureau lit les forfaits votés, enregistre un trajet et des frais réels, mais ne règle pas le taux.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
do $$ begin
  if (select valeur #>> '{zones,2,prix}' from public.reglages where cle = 'deplacement') <> '350' then raise exception 'ECHEC : forfaits non lisibles'; end if;
  perform set_config('test.formation', public.enregistrer_evenement(null, 'formation', 'Formation test', current_date + 3, null, '08:30', '17:00', 'Tours', null, false, null)::text, true);
  perform set_config('test.reunion', public.enregistrer_evenement(null, 'reunion', 'Réunion test', current_date + 3, null, '20:30', null, null, null, false, null)::text, true);
  perform public.enregistrer_trajet(current_setting('test.formation')::uuid, 0.6958, 47.3955, 254.44, 156);
  perform public.enregistrer_frais_reels(current_setting('test.formation')::uuid, 42, 1::smallint, 0::smallint);
  if (select trajet_km::text || '/' || peages::text from public.evenements where id = current_setting('test.formation')::uuid) <> '254.4/42.00' then
    raise exception 'ECHEC : trajet ou frais mal enregistrés';
  end if;
  begin
    perform public.enregistrer_trajet(current_setting('test.reunion')::uuid, 0.6, 47.3, 10, 10);
    raise exception 'ECHEC : trajet sur une réunion';
  exception when no_data_found then null; end;
  begin
    perform public.regler_taux_km(0.5);
    raise exception 'ECHEC : taux réglé par un non-administrateur';
  exception when insufficient_privilege then null; end;
end $$;

-- L'administrateur règle le taux une fois voté ; une valeur absurde est refusée.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  perform public.regler_taux_km(0.5);
  if (select valeur ->> 'taux_km' from public.reglages where cle = 'deplacement') <> '0.5' then raise exception 'ECHEC : taux non réglé'; end if;
  begin
    perform public.regler_taux_km(50);
    raise exception 'ECHEC : taux absurde accepté';
  exception when invalid_parameter_value then null; end;
end $$;

-- Le formateur ne lit pas les réglages et n'écrit aucun trajet.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.reglages) <> 0 then raise exception 'ECHEC : le formateur lit les réglages'; end if;
  begin
    perform public.enregistrer_trajet(current_setting('test.formation')::uuid, 0.6, 47.3, 10, 10);
    raise exception 'ECHEC : trajet écrit par un formateur';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : droits du déplacement vérifiés' as resultat;
rollback;
