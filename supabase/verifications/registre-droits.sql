-- Vérification du contrôle de la numérotation (le bureau lit les derniers numéros, personne d'autre), transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000e0a02', 'reg-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000e0a05', 'reg-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000e0a0201', '00000000-0000-4000-8000-0000000e0a02', 'reg-b.test@exemple.fr', 'B', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000e0a0501', '00000000-0000-4000-8000-0000000e0a05', 'reg-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
insert into public.numeros (serie, annee, dernier) values ('F', 2099, 3), ('D', 2099, 5);
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000e0a02","role":"authenticated"}', true);
do $$ begin
  if (select string_agg(serie || dernier, ',' order by serie) from public.numeros_de_l_annee(2099)) is distinct from 'D5,F3' then
    raise exception 'ECHEC : le bureau ne lit pas les derniers numéros';
  end if;
  begin
    perform 1 from public.numeros;
    raise exception 'ECHEC : les compteurs sont lisibles en direct';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000e0a05","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.numeros_de_l_annee(2099)) then raise exception 'ECHEC : un formateur lit les numéros'; end if;
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform public.numeros_de_l_annee(2099);
    raise exception 'ECHEC : un visiteur lit les numéros';
  exception when insufficient_privilege then null; end;
end $$;

select 'ok : contrôle de la numérotation vérifié' as resultat;
rollback;
