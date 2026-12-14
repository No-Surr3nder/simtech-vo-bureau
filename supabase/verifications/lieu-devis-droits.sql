-- Vérification du lieu de la formation dans le devis (le responsable seul ; changer le lieu retire
-- l'avis ; le même lieu ne change rien), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'lieu-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e2', 'lieu-b.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e1', 'lieu-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-0000000000e2', 'lieu-b.test@exemple.fr', 'B', 'Test', 'tresorier', false);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Lieu (essai)', null, null, null, null, null, true, true, null)::text, true);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000e001', null)::text, true);
  perform set_config('test.devis', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
  perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, 'Tours', 0.695848, 47.395476, 254.44, 156);
  if (select trajet_km from public.devis where id = current_setting('test.devis')::uuid) <> 254.4 then raise exception 'ECHEC : trajet non noté'; end if;
  begin
    perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, 'Tours', null, 47.39, null, null);
    raise exception 'ECHEC : point incomplet accepté';
  exception when sqlstate '22023' then null; end;
end $$;
-- Un avis donné (posé ici directement), puis le même lieu : l'avis reste ; un autre lieu : il est retiré.
reset role;
update public.devis set statut = 'premier_avis', avis1_par = '00000000-0000-4000-8000-00000000e001', avis1_le = now() where id = current_setting('test.devis')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, 'Tours', 0.695848, 47.395476, 254.4, 156);
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'premier_avis' then raise exception 'ECHEC : même lieu, avis retiré'; end if;
  perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, 'Orléans', 1.9086, 47.9025, 132.2, 98);
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'brouillon' then raise exception 'ECHEC : autre lieu, avis gardé'; end if;
  perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, '', null, null, null, null);
  if exists (select 1 from public.devis where id = current_setting('test.devis')::uuid and (lieu is not null or trajet_km is not null)) then raise exception 'ECHEC : lieu pas effacé'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.enregistrer_lieu_devis(current_setting('test.devis')::uuid, 'Tours', 0.69, 47.39, 254, 156);
    raise exception 'ECHEC : B change le lieu du devis de A';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : lieu du devis vérifié' as resultat;
rollback;
