-- Vérification du retrait annulable d'une fiche, dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000001c1', 'ca-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001c3', 'ca-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000001c101', '00000000-0000-4000-8000-0000000001c1', 'ca-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000001c301', '00000000-0000-4000-8000-0000000001c3', 'ca-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
insert into public.contacts (id, prenom, nom, categorie, note) values
  ('00000000-0000-4000-8000-0000000c0a01', 'Camille', 'Exemple', 'partenaire', 'Note du bureau');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c3","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.retirer_contact('00000000-0000-4000-8000-0000000c0a01');
    raise exception 'ECHEC : un formateur retire une fiche';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c1","role":"authenticated"}', true);
do $$
declare v_fiche jsonb;
begin
  v_fiche := public.retirer_contact('00000000-0000-4000-8000-0000000c0a01');
  if exists (select 1 from public.contacts where id = '00000000-0000-4000-8000-0000000c0a01') then raise exception 'ECHEC : fiche gardée'; end if;
  if public.restaurer_contact(v_fiche) <> '00000000-0000-4000-8000-0000000c0a01' then raise exception 'ECHEC : identifiant'; end if;
  if not exists (select 1 from public.contacts where id = '00000000-0000-4000-8000-0000000c0a01' and note = 'Note du bureau' and categorie = 'partenaire') then
    raise exception 'ECHEC : fiche pas remise telle quelle';
  end if;
end $$;

select 'ok : retrait annulable vérifié' as resultat;
rollback;
