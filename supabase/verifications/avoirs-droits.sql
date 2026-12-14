-- Vérification des avoirs (annuler une facture validée : motif, deux avis, numéro A, facture
-- annulée, nouvelle facture possible), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'avo-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b2', 'avo-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b3', 'avo-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-0000000000b1', 'avo-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-0000000000b2', 'avo-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000b003', '00000000-0000-4000-8000-0000000000b3', 'avo-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
update public.reglages set valeur = jsonb_set(jsonb_set(jsonb_set(valeur, '{tva,mention}', '"Mention d''essai"'),
  '{banque,iban}', '"FR7600000000000000000000000"'), '{banque,bic}', '"ESSAIFRPP"') where cle = 'identite';
select set_config('test.compteur', coalesce((select dernier from public.numeros where serie = 'A'
  and annee = extract(year from (now() at time zone 'Europe/Paris'))), 0)::text, true);
set local role authenticated;

-- Une facture validée : devis (A puis B), accepté, facture (A puis B).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Avo (essai)', null, '1 rue de l''Essai', '00000', 'Exempleville', '12345678900012', true, true, null)::text, true);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000b001', null)::text, true);
  perform set_config('test.devis', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
  perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation CA', 60::smallint, false, null, '[{"code":"FORM-CA","stagiaires":8,"jours":3}]'::jsonb);
  perform public.donner_avis_devis(current_setting('test.devis')::uuid);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin perform public.donner_avis_devis(current_setting('test.devis')::uuid); end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  perform public.decider_devis(current_setting('test.devis')::uuid, 'accepte');
  perform set_config('test.facture', public.creer_facture(current_setting('test.devis')::uuid)::text, true);
  perform public.enregistrer_facture(current_setting('test.facture')::uuid, 'Formation CA', current_date - 3, current_date - 1, null, null, null,
    '[{"code":"FORM-CA","libelle":"Formation CA","unite":"stagiaire_jour","stagiaires":8,"jours":3,"prix":"250"}]'::jsonb);
  perform public.donner_avis_facture(current_setting('test.facture')::uuid);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin
  perform public.donner_avis_facture(current_setting('test.facture')::uuid);
  -- B n'est pas responsable du dossier : il ne prépare pas l'avoir.
  begin
    perform public.creer_avoir(current_setting('test.facture')::uuid, 'Erreur de nombre de stagiaires');
    raise exception 'ECHEC : B prépare l''avoir d''un autre';
  exception when insufficient_privilege then null; end;
end $$;

-- F : rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.creer_avoir(current_setting('test.facture')::uuid, 'Erreur');
    raise exception 'ECHEC : un formateur prépare un avoir';
  exception when insufficient_privilege then null; end;
end $$;

-- A : prépare l'avoir (premier avis), pas deux ; ne le valide pas lui-même ; peut le retirer.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.creer_avoir(current_setting('test.facture')::uuid, 'x');
    raise exception 'ECHEC : avoir sans motif';
  exception when invalid_parameter_value then null; end;
  perform set_config('test.avoir', public.creer_avoir(current_setting('test.facture')::uuid, 'Erreur sur le nombre de stagiaires')::text, true);
  if (select total from public.avoirs where id = current_setting('test.avoir')::uuid) <> 6000 then raise exception 'ECHEC : montant de l''avoir'; end if;
  begin
    perform public.creer_avoir(current_setting('test.facture')::uuid, 'Encore une fois');
    raise exception 'ECHEC : deux avoirs pour une facture';
  exception when sqlstate 'BT001' then null; end;
  begin
    perform public.valider_avoir(current_setting('test.avoir')::uuid);
    raise exception 'ECHEC : avoir validé par qui l''a préparé';
  exception when sqlstate 'BT004' then null; end;
  if public.retirer_avoir(current_setting('test.avoir')::uuid) <> current_setting('test.facture')::uuid then raise exception 'ECHEC : avoir retiré'; end if;
  perform set_config('test.avoir', public.creer_avoir(current_setting('test.facture')::uuid, 'Erreur sur le nombre de stagiaires')::text, true);
  begin
    update public.avoirs set motif = 'Direct';
    raise exception 'ECHEC : écriture directe d''un avoir';
  exception when insufficient_privilege then null; end;
end $$;

-- B : valide (second avis). L'avoir est numéroté, la facture annulée.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$
declare
  v_attendu text := 'A-' || extract(year from (now() at time zone 'Europe/Paris')) || '-' || lpad((current_setting('test.compteur')::int + 1)::text, 3, '0');
begin
  if public.valider_avoir(current_setting('test.avoir')::uuid) is distinct from v_attendu then raise exception 'ECHEC : numéro attendu %', v_attendu; end if;
  if (select statut from public.factures where id = current_setting('test.facture')::uuid) <> 'annulee' then raise exception 'ECHEC : facture annulée'; end if;
  begin
    perform public.valider_avoir(current_setting('test.avoir')::uuid);
    raise exception 'ECHEC : avoir validé deux fois';
  exception when sqlstate 'BT002' then null; end;
end $$;

-- A : range le PDF, l'envoie sur Chorus Pro ; une nouvelle facture se prépare depuis le même devis.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$
declare
  v_chemin text := 'avoirs/' || (select numero from public.avoirs where id = current_setting('test.avoir')::uuid) || '.pdf';
begin
  begin
    insert into storage.objects (bucket_id, name) values ('pieces', 'avoirs/autre.pdf');
    raise exception 'ECHEC : PDF au mauvais nom rangé';
  exception when insufficient_privilege then null; end;
  insert into storage.objects (bucket_id, name) values ('pieces', v_chemin);
  perform public.archiver_pdf_avoir(current_setting('test.avoir')::uuid, v_chemin, repeat('e', 64));
  perform public.marquer_avoir_envoye(current_setting('test.avoir')::uuid, 'chorus', null);
  if (select statut from public.avoirs where id = current_setting('test.avoir')::uuid) <> 'envoye' then raise exception 'ECHEC : avoir envoyé'; end if;
  perform public.creer_facture(current_setting('test.devis')::uuid);
  if (select count(*) from public.factures where devis = current_setting('test.devis')::uuid) <> 2 then raise exception 'ECHEC : nouvelle facture après l''avoir'; end if;
  if not exists (select 1 from public.rechercher((select numero from public.avoirs where id = current_setting('test.avoir')::uuid)) where sorte = 'avoir') then
    raise exception 'ECHEC : avoir trouvé par son numéro';
  end if;
end $$;

select 'ok : avoirs vérifiés' as resultat;
rollback;
