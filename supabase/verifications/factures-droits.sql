-- Vérification des factures (depuis le devis accepté, deux avis, numéro F, archive, envoi, paiement),
-- dans une transaction annulée : rien n'est gardé, pas même les numéros consommés.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'fac-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'fac-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'fac-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-0000000000a1', 'fac-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000a002', '00000000-0000-4000-8000-0000000000a2', 'fac-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000a003', '00000000-0000-4000-8000-0000000000a3', 'fac-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
update public.reglages set valeur = jsonb_set(jsonb_set(jsonb_set(valeur, '{tva,mention}', '"Mention d''essai"'),
  '{banque,iban}', '"FR7600000000000000000000000"'), '{banque,bic}', '"ESSAIFRPP"') where cle = 'identite';
select set_config('test.compteur', coalesce((select dernier from public.numeros where serie = 'F'
  and annee = extract(year from (now() at time zone 'Europe/Paris'))), 0)::text, true);
set local role authenticated;

-- A : un devis complet (sans décharge), deux avis (A puis B), accepté.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Fac (essai)', null, '1 rue de l''Essai', '00000', 'Exempleville', '12345678900012', true, true, null)::text, true);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation CA', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000a001', null)::text, true);
  perform set_config('test.devis', public.creer_devis(current_setting('test.dossier')::uuid)::text, true);
  perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation CA', 60::smallint, false, null, '[{"code":"FORM-CA","stagiaires":8,"jours":3},{"code":"DEPL-Z2"}]'::jsonb);
  begin
    perform public.creer_facture(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : facture d''un devis non accepté';
  exception when sqlstate 'BT006' then null; end;
  perform public.donner_avis_devis(current_setting('test.devis')::uuid);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$ begin perform public.donner_avis_devis(current_setting('test.devis')::uuid); end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  perform public.decider_devis(current_setting('test.devis')::uuid, 'accepte');
  -- La facture : lignes recopiées, le dossier passe à l'étape Facture ; une seule par devis.
  perform set_config('test.facture', public.creer_facture(current_setting('test.devis')::uuid)::text, true);
  if (select count(*) from public.factures_lignes where facture = current_setting('test.facture')::uuid) <> 2 then raise exception 'ECHEC : lignes recopiées'; end if;
  if (select total from public.factures where id = current_setting('test.facture')::uuid) <> 6150 then raise exception 'ECHEC : total recopié'; end if;
  if (select etape from public.dossiers where id = current_setting('test.dossier')::uuid) <> 'facture' then raise exception 'ECHEC : étape Facture'; end if;
  begin
    perform public.creer_facture(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : deux factures pour un devis';
  exception when sqlstate 'BT001' then null; end;
  -- Sans dates de prestation (pas de formation à l'agenda) : pas d'avis.
  begin
    perform public.donner_avis_facture(current_setting('test.facture')::uuid);
    raise exception 'ECHEC : avis sans dates de prestation';
  exception when sqlstate 'BT003' then null; end;
  -- 7 stagiaires venus au lieu de 8 : 7 × 3 × 250 + 150 = 5 400.
  if public.enregistrer_facture(current_setting('test.facture')::uuid, 'Formation CA', current_date - 3, current_date - 1, 'EJ-0001', null, null,
       '[{"code":"FORM-CA","libelle":"Formation CA","unite":"stagiaire_jour","stagiaires":7,"jours":3,"prix":"250"},{"code":"DEPL-Z2","libelle":"Déplacement","unite":"session","quantite":1,"prix":"150"}]'::jsonb) is distinct from 5400.00 then
    raise exception 'ECHEC : total ajusté';
  end if;
  begin
    insert into public.factures (dossier, objet, cree_par) values (current_setting('test.dossier')::uuid, 'Direct', public.membre_courant_id());
    raise exception 'ECHEC : écriture directe d''une facture';
  exception when insufficient_privilege then null; end;
  perform public.donner_avis_facture(current_setting('test.facture')::uuid);
  begin
    perform public.donner_avis_facture(current_setting('test.facture')::uuid);
    raise exception 'ECHEC : deux avis de la même personne';
  exception when sqlstate 'BT004' then null; end;
end $$;

-- F : rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.factures) or exists (select 1 from public.factures_lignes) then raise exception 'ECHEC : un formateur voit les factures'; end if;
  begin
    perform public.donner_avis_facture(current_setting('test.facture')::uuid);
    raise exception 'ECHEC : un formateur donne un avis';
  exception when insufficient_privilege then null; end;
end $$;

-- B : second avis, la facture est numérotée, datée, avec son échéance.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
declare
  v_attendu text := 'F-' || extract(year from (now() at time zone 'Europe/Paris')) || '-' || lpad((current_setting('test.compteur')::int + 1)::text, 3, '0');
begin
  if public.donner_avis_facture(current_setting('test.facture')::uuid) is distinct from v_attendu then raise exception 'ECHEC : numéro attendu %', v_attendu; end if;
  if (select echeance - emis_le from public.factures where id = current_setting('test.facture')::uuid) <> 30 then raise exception 'ECHEC : échéance à 30 jours'; end if;
  if (select client ->> 'siret' from public.factures where id = current_setting('test.facture')::uuid) <> '12345678900012' then raise exception 'ECHEC : client figé'; end if;
  begin
    perform public.marquer_facture_envoyee(current_setting('test.facture')::uuid, 'chorus', null);
    raise exception 'ECHEC : B envoie la facture d''un autre';
  exception when insufficient_privilege then null; end;
end $$;

-- A : ne la modifie plus ; range son PDF ; la dépose sur Chorus Pro ; note le paiement.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare
  v_chemin text := 'factures/' || (select numero from public.factures where id = current_setting('test.facture')::uuid) || '.pdf';
begin
  begin
    perform public.enregistrer_facture(current_setting('test.facture')::uuid, 'X', null, null, null, null, null, '[]'::jsonb);
    raise exception 'ECHEC : facture validée modifiée';
  exception when sqlstate 'BT002' then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('pieces', 'factures/autre.pdf');
    raise exception 'ECHEC : PDF au mauvais nom rangé';
  exception when insufficient_privilege then null; end;
  insert into storage.objects (bucket_id, name) values ('pieces', v_chemin);
  perform public.archiver_pdf_facture(current_setting('test.facture')::uuid, v_chemin, repeat('c', 64));
  begin
    perform public.archiver_pdf_facture(current_setting('test.facture')::uuid, v_chemin, repeat('d', 64));
    raise exception 'ECHEC : archive remplacée';
  exception when sqlstate 'BT005' then null; end;
  perform public.marquer_facture_envoyee(current_setting('test.facture')::uuid, 'chorus', null);
  if (select envoyee_par from public.factures where id = current_setting('test.facture')::uuid) <> 'chorus' then raise exception 'ECHEC : déposée sur Chorus Pro'; end if;
  begin
    perform public.marquer_facture_payee(current_setting('test.facture')::uuid, current_date + 5, null);
    raise exception 'ECHEC : paiement dans le futur';
  exception when invalid_parameter_value then null; end;
  perform public.marquer_facture_payee(current_setting('test.facture')::uuid, current_date, 'Virement');
  if (select statut from public.factures where id = current_setting('test.facture')::uuid) <> 'payee' then raise exception 'ECHEC : payée'; end if;
  if (select etape from public.dossiers where id = current_setting('test.dossier')::uuid) <> 'paye' then raise exception 'ECHEC : dossier payé'; end if;
end $$;

-- B : prévenu du paiement ; la facture se trouve par son numéro.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where titre = 'Facture payée') then raise exception 'ECHEC : paiement notifié'; end if;
  if not exists (select 1 from public.rechercher((select numero from public.factures where id = current_setting('test.facture')::uuid)) where sorte = 'facture') then
    raise exception 'ECHEC : facture trouvée par son numéro';
  end if;
  -- La compta : la vente et le paiement sont passés tout seuls, et lettrés au compte client.
  if (select count(*) from public.ecritures where source_id = current_setting('test.facture')::uuid and source in ('facture', 'paiement')) <> 2 then
    raise exception 'ECHEC : écritures de la facture';
  end if;
  if (select count(*) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source_id = current_setting('test.facture')::uuid and l.compte = '411' and l.lettre is not null) <> 2 then
    raise exception 'ECHEC : facture payée non lettrée';
  end if;
  if (select sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source_id = current_setting('test.facture')::uuid and l.compte = '706') <> 5400 then
    raise exception 'ECHEC : vente au 706';
  end if;
end $$;

reset role;
set constraints all immediate;
select 'ok : factures vérifiées' as resultat;
rollback;
