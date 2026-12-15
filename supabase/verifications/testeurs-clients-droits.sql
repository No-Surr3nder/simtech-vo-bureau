-- Vérification du SDIS accolé aux testeurs SimFlow, dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000f7', 'tc-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f8', 'tc-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000f701', '00000000-0000-4000-8000-0000000000f7', 'tc-a.test@exemple.fr', 'A', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000f801', '00000000-0000-4000-8000-0000000000f8', 'tc-f.test@exemple.fr', 'F', 'Test', 'formateur');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f7","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Testeurs (essai)', null, null, null, null, null, true, false, null)::text, true);
  perform public.accoler_sdis(' Paul@Exemple.FR ', current_setting('test.client')::uuid);
  if (select email from public.testeurs_clients) <> 'paul@exemple.fr' then raise exception 'ECHEC : adresse non rangée'; end if;
  perform public.accoler_sdis('paul@exemple.fr', current_setting('test.client')::uuid);
  if (select count(*) from public.testeurs_clients) <> 1 then raise exception 'ECHEC : doublon'; end if;
  begin
    perform public.accoler_sdis('pas-une-adresse', current_setting('test.client')::uuid);
    raise exception 'ECHEC : adresse fausse acceptée';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f8","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.testeurs_clients) then raise exception 'ECHEC : un formateur voit les SDIS des testeurs'; end if;
  begin
    perform public.accoler_sdis('marie@exemple.fr', current_setting('test.client')::uuid);
    raise exception 'ECHEC : un formateur accole un SDIS';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f7","role":"authenticated"}', true);
do $$ begin
  perform public.accoler_sdis('paul@exemple.fr', null);
  if exists (select 1 from public.testeurs_clients) then raise exception 'ECHEC : retrait'; end if;
end $$;
select 'ok : SDIS des testeurs vérifiés' as resultat;
rollback;
