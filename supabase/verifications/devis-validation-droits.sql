-- Vérification de la validation des devis (deux avis, numéros, archive, envoi, réponse),
-- dans une transaction annulée : rien n'est gardé, pas même les numéros consommés.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000f1', 'val-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f2', 'val-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f3', 'val-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000f1', 'val-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000f2', 'val-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000f3', 'val-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
-- Pour l'essai : une asso au complet (mention TVA, assurance) et une décharge validée.
update public.reglages set valeur = jsonb_set(jsonb_set(jsonb_set(valeur, '{tva,mention}', '"Mention d''essai"'),
  '{assurance,assureur}', '"Assureur d''essai"'), '{assurance,police}', '"0000"') where cle = 'identite';
update public.reglages set valeur = valeur || '{"statut": "validé"}' where cle = 'decharge';
select set_config('test.compteur', coalesce((select dernier from public.numeros where serie = 'D'
  and annee = extract(year from (now() at time zone 'Europe/Paris'))), 0)::text, true);
set local role authenticated;

-- A : un client complet, son dossier, un devis prêt ; un second devis sans prix.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Val (essai)', null, '1 rue de l''Essai', '00000', 'Exempleville', '12345678900012', true, true, null)::text, true);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000f001', null)::text, true);
  perform set_config('test.devis', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
  perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation CA', 60::smallint, true, null, '[{"code":"FORM-CA","stagiaires":8,"jours":3}]'::jsonb);
  perform set_config('test.sansprix', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
  perform public.enregistrer_devis(current_setting('test.sansprix')::uuid, 'Licence', 60::smallint, false, null, '[{"code":"SIMFLOW-AN"}]'::jsonb);
  begin
    perform public.donner_avis_devis(current_setting('test.sansprix')::uuid);
    raise exception 'ECHEC : avis sur un devis incomplet';
  exception when sqlstate 'BT003' then null; end;
  if public.donner_avis_devis(current_setting('test.devis')::uuid) is not null then raise exception 'ECHEC : le premier avis ne numérote pas'; end if;
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'premier_avis' then raise exception 'ECHEC : premier avis'; end if;
  begin
    perform public.donner_avis_devis(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : deux avis de la même personne';
  exception when sqlstate 'BT004' then null; end;
  -- Retirer son avis, puis le redonner.
  perform public.retirer_avis_devis(current_setting('test.devis')::uuid);
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'brouillon' then raise exception 'ECHEC : avis retiré'; end if;
  perform public.donner_avis_devis(current_setting('test.devis')::uuid);
  begin
    update public.numeros set dernier = 0;
    raise exception 'ECHEC : écriture directe des numéros';
  exception when insufficient_privilege then null; end;
end $$;

-- F (formateur) : ni avis, ni lecture.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.donner_avis_devis(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : un formateur donne un avis';
  exception when insufficient_privilege then null; end;
end $$;

-- B : prévenu, donne le second avis ; le devis est numéroté, son client figé.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$
declare
  v_attendu text := 'D-' || extract(year from (now() at time zone 'Europe/Paris')) || '-' || lpad((current_setting('test.compteur')::int + 1)::text, 3, '0');
begin
  if not exists (select 1 from public.notifications where regroupement = 'avis:' || current_setting('test.devis') and lu_le is null) then
    raise exception 'ECHEC : demande d''avis notifiée';
  end if;
  begin
    perform public.donner_avis_devis(current_setting('test.sansprix')::uuid);
    raise exception 'ECHEC : B donne le premier avis à la place du responsable';
  exception when sqlstate 'BT003' or insufficient_privilege then null; end;
  if public.donner_avis_devis(current_setting('test.devis')::uuid) is distinct from v_attendu then raise exception 'ECHEC : numéro attendu %', v_attendu; end if;
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'valide' then raise exception 'ECHEC : devis validé'; end if;
  if (select client ->> 'siret' from public.devis where id = current_setting('test.devis')::uuid) <> '12345678900012' then raise exception 'ECHEC : client figé'; end if;
  if exists (select 1 from public.notifications where regroupement = 'avis:' || current_setting('test.devis') and lu_le is null) then
    raise exception 'ECHEC : demande d''avis classée après validation';
  end if;
  -- Un devis validé ne bouge plus, ne se supprime plus, ne se revalide pas.
  begin
    perform public.donner_avis_devis(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : avis sur un devis validé';
  exception when sqlstate 'BT002' then null; end;
  -- B n'est pas responsable : il ne l'envoie pas.
  begin
    perform public.marquer_devis_envoye(current_setting('test.devis')::uuid, 'x@exemple.fr');
    raise exception 'ECHEC : B envoie le devis d''un autre';
  exception when insufficient_privilege then null; end;
end $$;

-- A : archive le PDF (une seule fois, au bon nom), l'envoie, note l'acceptation.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$
declare
  v_numero text := (select numero from public.devis where id = current_setting('test.devis')::uuid);
  v_chemin text := 'devis/' || v_numero || '.pdf';
  v_n integer;
begin
  begin
    perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'X', 60::smallint, true, null, '[]'::jsonb);
    raise exception 'ECHEC : devis validé modifié';
  exception when sqlstate 'BT002' then null; end;
  begin
    perform public.archiver_pdf_devis(current_setting('test.devis')::uuid, 'devis/autre.pdf', repeat('a', 64));
    raise exception 'ECHEC : archive sous un autre nom';
  exception when invalid_parameter_value then null; end;
  -- Le tiroir : seul le nom attendu entre, et rien ne s'efface.
  begin
    insert into storage.objects (bucket_id, name) values ('pieces', 'devis/autre.pdf');
    raise exception 'ECHEC : fichier au mauvais nom rangé';
  exception when insufficient_privilege then null; end;
  insert into storage.objects (bucket_id, name) values ('pieces', v_chemin);
  perform public.archiver_pdf_devis(current_setting('test.devis')::uuid, v_chemin, repeat('a', 64));
  perform public.archiver_pdf_devis(current_setting('test.devis')::uuid, v_chemin, repeat('a', 64));
  begin
    perform public.archiver_pdf_devis(current_setting('test.devis')::uuid, v_chemin, repeat('b', 64));
    raise exception 'ECHEC : archive remplacée';
  exception when sqlstate 'BT005' then null; end;
  update storage.objects set name = 'devis/change.pdf' where bucket_id = 'pieces' and name = v_chemin;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'ECHEC : fichier archivé renommé'; end if;
  begin
    insert into storage.objects (bucket_id, name) values ('pieces', v_chemin || '.bis');
    raise exception 'ECHEC : second fichier rangé';
  exception when insufficient_privilege then null; end;

  perform public.marquer_devis_envoye(current_setting('test.devis')::uuid, 'contact@exemple.fr');
  if (select statut from public.devis where id = current_setting('test.devis')::uuid) <> 'envoye' then raise exception 'ECHEC : envoyé'; end if;
  begin
    perform public.decider_devis(current_setting('test.devis')::uuid, 'brouillon');
    raise exception 'ECHEC : réponse inconnue acceptée';
  exception when sqlstate 'BT006' then null; end;
  perform public.decider_devis(current_setting('test.devis')::uuid, 'accepte');
  if (select etape from public.dossiers where id = current_setting('test.dossier')::uuid) <> 'formation' then raise exception 'ECHEC : le dossier passe à la formation'; end if;
  begin
    perform public.marquer_devis_envoye(current_setting('test.devis')::uuid, null);
    raise exception 'ECHEC : devis accepté renvoyé';
  exception when sqlstate 'BT006' then null; end;
end $$;

-- B : prévenu de l'acceptation ; le devis se trouve par son numéro.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where titre = 'SDIS Val (essai) a accepté le devis') then raise exception 'ECHEC : acceptation notifiée'; end if;
  if not exists (select 1 from public.rechercher((select numero from public.devis where id = current_setting('test.devis')::uuid)) where sorte = 'devis') then
    raise exception 'ECHEC : devis trouvé par son numéro';
  end if;
end $$;

select 'ok : validation des devis vérifiée' as resultat;
rollback;
