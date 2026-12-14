-- Vérification des devis, du catalogue et des réglages de l'asso, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'dev-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e2', 'dev-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e3', 'dev-f.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e4', 'dev-c.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e1', 'dev-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000e002', '00000000-0000-4000-8000-0000000000e2', 'dev-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000e003', '00000000-0000-4000-8000-0000000000e3', 'dev-f.test@exemple.fr', 'F', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000e004', '00000000-0000-4000-8000-0000000000e4', 'dev-c.test@exemple.fr', 'C', 'Test', 'membre_bureau', true);
set local role authenticated;

-- A : un client avec la VO en place, un autre sans réponse ; un dossier chacun ; deux devis.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.vo', public.enregistrer_client(null, 'SDIS Vo (essai)', null, '1 rue de l''Essai', '00000', 'Exempleville', null, true, true, null)::text, true);
  perform set_config('test.sans', public.enregistrer_client(null, 'SDIS Sans (essai)', null, null, null, null, null, true, null, null)::text, true);
  perform set_config('test.dvo', public.creer_dossier('affaire', 'Formation CA', current_setting('test.vo')::uuid, '00000000-0000-4000-8000-00000000e001', null)::text, true);
  perform set_config('test.dsans', public.creer_dossier('affaire', 'Information', current_setting('test.sans')::uuid, '00000000-0000-4000-8000-00000000e001', null)::text, true);
  perform set_config('test.devis', public.creer_devis(current_setting('test.dvo')::uuid)::text, true);
  if (select etape from public.dossiers where id = current_setting('test.dvo')::uuid) <> 'devis' then raise exception 'ECHEC : le dossier passe à l''étape devis'; end if;
  if (select objet from public.devis where id = current_setting('test.devis')::uuid) <> 'Formation CA' then raise exception 'ECHEC : objet repris du dossier'; end if;

  -- Catalogue (VO en place) : 8 stagiaires × 3 jours × 250 + zone 2 (150) = 6 150.
  if public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation chef d''agrès', 60::smallint, true, null,
       '[{"code":"FORM-CA","stagiaires":8,"jours":3},{"code":"DEPL-Z2"}]'::jsonb) is distinct from 6150.00 then
    raise exception 'ECHEC : total du catalogue';
  end if;
  if (select quantite from public.devis_lignes where devis = current_setting('test.devis')::uuid and ordre = 1) <> 24 then raise exception 'ECHEC : stagiaires × jours'; end if;
  if (select prix from public.devis_lignes where devis = current_setting('test.devis')::uuid and ordre = 1) <> 250 then raise exception 'ECHEC : prix du catalogue'; end if;

  -- Un prix non voté laisse le total vide ; une ligne libre prend le prix saisi.
  if public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation chef d''agrès', 60::smallint, true, null,
       '[{"code":"FORM-CA","stagiaires":8,"jours":3},{"code":"SIMFLOW-AN"}]'::jsonb) is not null then
    raise exception 'ECHEC : un prix non voté ne s''invente pas';
  end if;
  if public.enregistrer_devis(current_setting('test.devis')::uuid, 'Formation chef d''agrès', 60::smallint, true, null,
       '[{"libelle":"Supplément","quantite":2,"prix":"75"}]'::jsonb) is distinct from 150.00 then
    raise exception 'ECHEC : ligne libre au prix saisi';
  end if;
  begin
    perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Trop', 60::smallint, true, null,
      (select jsonb_agg(jsonb_build_object('libelle', 'L' || i, 'prix', 1)) from generate_series(1, 31) i));
    raise exception 'ECHEC : trente lignes au plus';
  exception when invalid_parameter_value then null; end;

  -- Sans VO en place (ou inconnue) : pas de prix du catalogue, seulement une saisie explicite.
  perform set_config('test.devis2', public.creer_devis(current_setting('test.dsans')::uuid)::text, true);
  if public.enregistrer_devis(current_setting('test.devis2')::uuid, 'Information', 60::smallint, false, null,
       '[{"code":"INFO-VENTIL-J"}]'::jsonb) is not null then
    raise exception 'ECHEC : grille appliquée sans VO en place';
  end if;
  if public.enregistrer_devis(current_setting('test.devis2')::uuid, 'Information', 60::smallint, false, null,
       '[{"code":"INFO-VENTIL-J","prix_saisi":true,"prix":"500"}]'::jsonb) is distinct from 500.00 then
    raise exception 'ECHEC : prix saisi sur devis';
  end if;

  begin
    insert into public.devis (dossier, objet, cree_par) values (current_setting('test.dvo')::uuid, 'Direct', public.membre_courant_id());
    raise exception 'ECHEC : écriture directe d''un devis';
  exception when insufficient_privilege then null; end;
  begin
    perform public.regler_prestation('FORM-CA', 1, current_date, null);
    raise exception 'ECHEC : un membre non administrateur change un prix';
  exception when insufficient_privilege then null; end;
end $$;

-- B (bureau, pas responsable) : voit le devis, mais ne le modifie ni ne le supprime ; pas de réglages.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.devis where id = current_setting('test.devis')::uuid) then raise exception 'ECHEC : le bureau voit les devis'; end if;
  if (select count(*) from public.prestations) < 11 then raise exception 'ECHEC : le bureau lit le catalogue'; end if;
  if not exists (select 1 from public.reglages where cle = 'identite') then raise exception 'ECHEC : le bureau lit l''identité'; end if;
  begin
    perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'X', 60::smallint, true, null, '[]'::jsonb);
    raise exception 'ECHEC : B modifie le devis d''un autre';
  exception when insufficient_privilege then null; end;
  begin
    perform public.supprimer_devis(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : B supprime le devis d''un autre';
  exception when insufficient_privilege then null; end;
  begin
    perform public.modifier_decharge('[["Titre","Texte"]]'::jsonb, null);
    raise exception 'ECHEC : B modifie la décharge';
  exception when insufficient_privilege then null; end;
  begin
    perform public.regler_identite('{}'::jsonb);
    raise exception 'ECHEC : B modifie l''identité';
  exception when insufficient_privilege then null; end;
end $$;

-- F (formateur) : ni devis, ni lignes, ni catalogue, ni identité ; aucune fonction.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.devis) or exists (select 1 from public.devis_lignes) then raise exception 'ECHEC : un formateur voit les devis'; end if;
  if exists (select 1 from public.prestations) then raise exception 'ECHEC : un formateur voit les prix'; end if;
  if exists (select 1 from public.reglages) then raise exception 'ECHEC : un formateur voit les réglages'; end if;
  begin
    perform public.creer_devis(current_setting('test.dvo')::uuid);
    raise exception 'ECHEC : un formateur crée un devis';
  exception when insufficient_privilege then null; end;
end $$;

-- C (administrateur) : règle un prix, corrige puis valide la décharge ; un IBAN faux est refusé.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e4","role":"authenticated"}', true);
do $$ begin
  perform public.regler_prestation('SIMFLOW-AN', 900, '2027-01-15', 'Essai');
  if (select prix from public.prestations where code = 'SIMFLOW-AN') <> 900 then raise exception 'ECHEC : prix réglé'; end if;
  perform public.regler_prestation('SIMFLOW-AN', null, '2027-01-15', null);
  if (select vote_le from public.prestations where code = 'SIMFLOW-AN') is not null then raise exception 'ECHEC : pas de date de vote sans prix'; end if;
  perform public.regler_decharge(true);
  if (select valeur ->> 'statut' from public.reglages where cle = 'decharge') <> 'validé' then raise exception 'ECHEC : décharge validée'; end if;
  perform public.modifier_decharge('[["Titre","Texte corrigé"]]'::jsonb, 'Encadré');
  if (select valeur ->> 'statut' from public.reglages where cle = 'decharge') <> 'projet' then raise exception 'ECHEC : un texte corrigé repasse en projet'; end if;
  begin
    perform public.regler_identite('{"banque":{"iban":"FR12"}}'::jsonb);
    raise exception 'ECHEC : IBAN mal formé accepté';
  exception when invalid_parameter_value then null; end;
  -- L'administrateur peut aussi reprendre le devis de A.
  perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'Repris', 60::smallint, true, null, '[]'::jsonb);
end $$;

-- Un devis validé ne se modifie plus, ne se supprime plus.
reset role;
update public.devis set statut = 'valide' where id = current_setting('test.devis')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.enregistrer_devis(current_setting('test.devis')::uuid, 'X', 60::smallint, true, null, '[]'::jsonb);
    raise exception 'ECHEC : devis validé modifié';
  exception when sqlstate 'BT002' then null; end;
  begin
    perform public.supprimer_devis(current_setting('test.devis')::uuid);
    raise exception 'ECHEC : devis validé supprimé';
  exception when sqlstate 'BT002' then null; end;
  perform public.supprimer_devis(current_setting('test.devis2')::uuid);
  if exists (select 1 from public.devis where id = current_setting('test.devis2')::uuid) then raise exception 'ECHEC : brouillon supprimé'; end if;
end $$;

select 'ok : droits des devis vérifiés' as resultat;
rollback;
