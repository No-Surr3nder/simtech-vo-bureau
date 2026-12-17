-- Vérification de la banque gardée et du rapprochement (relevé, automatique, gestes, droits), transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000b0a01', 'bq-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000b0a02', 'bq-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000b0a04', 'bq-t.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000b0a05', 'bq-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000b0a0101', '00000000-0000-4000-8000-0000000b0a01', 'bq-a.test@exemple.fr', 'A', 'Test', 'president', true),
  ('00000000-0000-4000-8000-00000b0a0201', '00000000-0000-4000-8000-0000000b0a02', 'bq-b.test@exemple.fr', 'B', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000b0a0401', '00000000-0000-4000-8000-0000000b0a04', 'bq-t.test@exemple.fr', 'T', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000b0a0501', '00000000-0000-4000-8000-0000000b0a05', 'bq-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- Des écritures de banque déjà en compta : un paiement de facture (avec son numéro), un autre paiement, un
-- montant en double (deux mouvements possibles), un règlement à séparer.
do $$ begin
  perform set_config('test.e1', public.passer_ecriture('BQ', '2026-03-04', 'Paiement essai', 'F-2026-901', '2026-03-01', 'manuelle', null,
    '[{"compte":"512","debit":1234.56},{"compte":"411","credit":1234.56}]'::jsonb)::text, true);
  perform set_config('test.e2', public.passer_ecriture('BQ', '2026-03-12', 'Paiement sans numéro', null, null, 'manuelle', null,
    '[{"compte":"512","debit":777.77},{"compte":"411","credit":777.77}]'::jsonb)::text, true);
  perform set_config('test.e3', public.passer_ecriture('BQ', '2026-03-20', 'Paiement en double', null, null, 'manuelle', null,
    '[{"compte":"512","debit":888.88},{"compte":"411","credit":888.88}]'::jsonb)::text, true);
end $$;
set constraints all immediate;
set constraints all deferred;

-- Le serveur range le relevé : le rapprochement automatique relie ce qui ne fait aucun doute.
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare v_n integer;
begin
  v_n := public.ranger_mouvements('[
    {"id":"essai-m1","compte":"essai","le":"2026-03-05","montant":1234.56,"libelle":"VIR SDIS ESSAI","reference":"Facture F-2026-901"},
    {"id":"essai-m2","compte":"essai","le":"2026-03-10","montant":777.77,"libelle":"VIR SANS REFERENCE"},
    {"id":"essai-m3","compte":"essai","le":"2026-03-15","montant":-3.5,"libelle":"FRAIS TENUE DE COMPTE"},
    {"id":"essai-m4","compte":"essai","le":"2026-03-18","montant":50,"libelle":"VIR DON ESSAI"},
    {"id":"essai-m5","compte":"essai","le":"2026-03-19","montant":888.88,"libelle":"VIR DOUBLE 1"},
    {"id":"essai-m6","compte":"essai","le":"2026-03-21","montant":888.88,"libelle":"VIR DOUBLE 2"},
    {"id":"essai-m0","compte":"essai","le":"2026-03-21","montant":0,"libelle":"ZERO"}
  ]'::jsonb);
  if v_n <> 6 then raise exception 'ECHEC : % mouvements rangés au lieu de 6', v_n; end if;
  if public.ranger_mouvements('[{"id":"essai-m1","compte":"essai","le":"2026-03-05","montant":1,"libelle":"Changé"}]'::jsonb) <> 0
     or (select montant from public.mouvements_banque where id = 'essai-m1') <> 1234.56 then
    raise exception 'ECHEC : un mouvement déjà rangé a changé';
  end if;
end $$;
do $$ begin
  if (select l.ecriture from public.mouvements_banque m join public.lignes_ecriture l on l.id = m.ligne where m.id = 'essai-m1') <> current_setting('test.e1')::uuid
     or not (select auto from public.mouvements_banque where id = 'essai-m1') then
    raise exception 'ECHEC : le paiement avec son numéro n''est pas rapproché';
  end if;
  if (select l.ecriture from public.mouvements_banque m join public.lignes_ecriture l on l.id = m.ligne where m.id = 'essai-m2') <> current_setting('test.e2')::uuid then
    raise exception 'ECHEC : le seul montant égal à 15 jours près n''est pas rapproché';
  end if;
  if exists (select 1 from public.mouvements_banque where id in ('essai-m5', 'essai-m6') and ligne is not null) then
    raise exception 'ECHEC : un montant en double est rapproché tout seul';
  end if;
  if exists (select 1 from public.journal where objet = 'mouvements_banque') then
    raise exception 'ECHEC : le relevé est noté au journal';
  end if;
end $$;
-- Une erreur de relevé est notée sans effacer la date du dernier relevé réussi.
do $$ begin
  perform public.ranger_mouvements(null, 'Qonto refuse la clé');
  if (select erreur from public.releve_banque) <> 'Qonto refuse la clé' or (select releve_le from public.releve_banque) is null then
    raise exception 'ECHEC : erreur de relevé';
  end if;
end $$;

-- B (bureau) voit les mouvements et l'état du relevé, mais ne rapproche pas.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000b0a02","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mouvements_banque where id like 'essai-%') <> 6 then raise exception 'ECHEC : B ne voit pas les mouvements'; end if;
  if (select erreur from public.dernier_releve_banque()) is null then raise exception 'ECHEC : B ne voit pas l''état du relevé'; end if;
  begin
    perform public.passer_mouvement('essai-m3', 'frais_bancaires', null);
    raise exception 'ECHEC : B passe une écriture de banque';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ranger_mouvements('[]'::jsonb);
    raise exception 'ECHEC : une personne connectée range des mouvements';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rapprocher_auto();
    raise exception 'ECHEC : une personne connectée lance le rapprochement';
  exception when insufficient_privilege then null; end;
end $$;

-- F (formateur) ne voit rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000b0a05","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mouvements_banque) or exists (select 1 from public.dernier_releve_banque()) then
    raise exception 'ECHEC : un formateur voit la banque';
  end if;
  begin
    perform public.separer_mouvement('essai-m1');
    raise exception 'ECHEC : un formateur sépare un mouvement';
  exception when insufficient_privilege then null; end;
end $$;

-- T (trésorier) : frais bancaires, relie un des deux montants en double, sépare le rapprochement automatique faux.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000b0a04","role":"authenticated"}', true);
do $$
declare v_e uuid;
begin
  begin
    perform public.passer_mouvement('essai-m4', 'frais_bancaires', null);
    raise exception 'ECHEC : des frais bancaires sur une entrée';
  exception when sqlstate '22023' then null; end;
  v_e := public.passer_mouvement('essai-m3', 'frais_bancaires', null);
  if (select string_agg(compte || ':' || debit || ':' || credit, ',' order by ordre) from public.lignes_ecriture where ecriture = v_e) <> '627:3.50:0.00,512:0.00:3.50' then
    raise exception 'ECHEC : écriture des frais bancaires';
  end if;
  begin
    perform public.rapprocher_mouvement('essai-m5', (select id from public.lignes_ecriture where ecriture = current_setting('test.e1')::uuid and compte = '512'));
    raise exception 'ECHEC : rapprochement d''un montant différent';
  exception when sqlstate 'BT014' then null; end;
  perform public.rapprocher_mouvement('essai-m5', (select id from public.lignes_ecriture where ecriture = current_setting('test.e3')::uuid and compte = '512'));
  perform public.separer_mouvement('essai-m2');
  if (select ligne from public.mouvements_banque where id = 'essai-m2') is not null then raise exception 'ECHEC : séparation'; end if;
end $$;
set constraints all immediate;
set constraints all deferred;
do $$ begin
  if (select ligne from public.mouvements_banque where id = 'essai-m2') is not null then
    raise exception 'ECHEC : le rapprochement automatique reprend ce qu''une personne a séparé';
  end if;
  if (select count(*) from public.journal where objet = 'mouvements_banque') <> 3 then
    raise exception 'ECHEC : % gestes notés au journal au lieu de 3', (select count(*) from public.journal where objet = 'mouvements_banque');
  end if;
end $$;

-- A (administrateur) : un don reçu, puis séparé (l'écriture est contre-passée, le mouvement redevient libre).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000b0a01","role":"authenticated"}', true);
do $$
declare v_e uuid;
begin
  begin
    perform public.passer_mouvement('essai-m4', 'loterie', null);
    raise exception 'ECHEC : nature inconnue acceptée';
  exception when sqlstate '22023' then null; end;
  v_e := public.passer_mouvement('essai-m4', 'don', 'Don de M. Essai');
  if (select string_agg(compte || ':' || debit || ':' || credit, ',' order by ordre) from public.lignes_ecriture where ecriture = v_e) <> '512:50.00:0.00,7541:0.00:50.00' then
    raise exception 'ECHEC : écriture du don';
  end if;
  begin
    perform public.passer_mouvement('essai-m4', 'don', null);
    raise exception 'ECHEC : deux écritures pour un mouvement';
  exception when no_data_found then null; end;
  perform public.separer_mouvement('essai-m4');
  if (select annulee_par from public.ecritures where id = v_e) is null then raise exception 'ECHEC : le don séparé n''est pas contre-passé'; end if;
  perform set_config('test.don', v_e::text, true);
end $$;
set constraints all immediate;
set constraints all deferred;
do $$ begin
  if (select ligne from public.mouvements_banque where id = 'essai-m4') is not null then
    raise exception 'ECHEC : le mouvement du don reste relié à une écriture contre-passée';
  end if;
end $$;

-- Une écriture reliée puis contre-passée (paiement annulé) libère son mouvement.
reset role;
do $$ begin
  perform public.contrepasser(current_setting('test.e1')::uuid, '2026-03-25', 'Annulation essai');
end $$;
set constraints all immediate;
do $$ begin
  if (select ligne from public.mouvements_banque where id = 'essai-m1') is not null then
    raise exception 'ECHEC : le mouvement reste relié à un paiement contre-passé';
  end if;
end $$;

select 'ok : banque gardée et rapprochement vérifiés' as resultat;
rollback;
