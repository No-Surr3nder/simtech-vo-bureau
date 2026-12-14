-- Vérification des dossiers et des clients, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000d1', 'dos-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d2', 'dos-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d3', 'dos-f.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d4', 'dos-c.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-0000000000d1', 'dos-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000d002', '00000000-0000-4000-8000-0000000000d2', 'dos-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000d003', '00000000-0000-4000-8000-0000000000d3', 'dos-f.test@exemple.fr', 'F', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000d004', '00000000-0000-4000-8000-0000000000d4', 'dos-c.test@exemple.fr', 'C', 'Test', 'membre_bureau', true);
set local role authenticated;

-- A : un client, un contact, un dossier à prendre, un projet ; une tâche et une formation du dossier.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Zèbre (essai)', 'Groupement formation', null, '00000', 'Exempleville', '123 456 789 00012', true, null, null)::text, true);
  if (select siret from public.clients where id = current_setting('test.client')::uuid) <> '12345678900012' then raise exception 'ECHEC : SIRET nettoyé'; end if;
  perform public.enregistrer_contact(null, current_setting('test.client')::uuid, 'Camille', 'Essai', 'Chef de groupement', 'Camille.Essai@Exemple.fr', '01 23 45 67 89');
  if (select email from public.contacts where client = current_setting('test.client')::uuid) <> 'camille.essai@exemple.fr' then raise exception 'ECHEC : adresse en minuscules'; end if;
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation chef d''agrès', current_setting('test.client')::uuid, null, 'Demande reçue par mail')::text, true);
  perform set_config('test.projet', public.creer_dossier('projet', 'Assemblée générale', null, '00000000-0000-4000-8000-00000000d001', null)::text, true);
  if (select etape from public.dossiers where id = current_setting('test.dossier')::uuid) <> 'demande' then raise exception 'ECHEC : étape de départ'; end if;
  if (select etape from public.dossiers where id = current_setting('test.projet')::uuid) is not null then raise exception 'ECHEC : un projet n''a pas d''étapes'; end if;
  begin
    perform public.creer_dossier('affaire', 'Sans client', null, null, null);
    raise exception 'ECHEC : affaire sans client';
  exception when check_violation then null; end;
  begin
    perform public.creer_dossier('affaire', 'Au formateur', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000d003', null);
    raise exception 'ECHEC : dossier confié à un formateur';
  exception when invalid_parameter_value then null; end;
  begin
    insert into public.dossiers (sorte, titre, cree_par) values ('projet', 'Direct', public.membre_courant_id());
    raise exception 'ECHEC : écriture directe';
  exception when insufficient_privilege then null; end;
  perform set_config('test.tache', public.creer_tache('Relancer le SDIS', null, null, null, current_setting('test.dossier')::uuid)::text, true);
  perform set_config('test.formation', public.enregistrer_evenement(null, 'formation', 'Formation Zèbre', current_date + 30, null, '08:30', null, null, null, false, null, current_setting('test.dossier')::uuid)::text, true);
  if (select dossier from public.taches where id = current_setting('test.tache')::uuid) is distinct from current_setting('test.dossier')::uuid then raise exception 'ECHEC : tâche du dossier'; end if;
  if (select dossier from public.evenements where id = current_setting('test.formation')::uuid) is distinct from current_setting('test.dossier')::uuid then raise exception 'ECHEC : formation du dossier'; end if;
end $$;

-- B : prévenu du dossier à prendre, le prend, le fait avancer, le passe à A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where categorie = 'dossiers' and titre = 'Nouveau dossier à prendre' and texte = 'SDIS Zèbre (essai) · Formation chef d''agrès') then
    raise exception 'ECHEC : notification du dossier à prendre';
  end if;
  perform public.prendre_dossier(current_setting('test.dossier')::uuid);
  if (select changer_etape_dossier from public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'devis')) <> 'demande' then raise exception 'ECHEC : étape d''avant'; end if;
  perform public.ajouter_note_dossier(current_setting('test.projet')::uuid, 'Je peux aider');
  perform public.passer_dossier(current_setting('test.dossier')::uuid, '00000000-0000-4000-8000-00000000d001');
  begin
    perform public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'formation');
    raise exception 'ECHEC : B fait avancer un dossier qui n''est plus le sien';
  exception when insufficient_privilege then null; end;
end $$;

-- A : prévenu qu'on lui a passé le dossier et de la note sur son projet ; « Je prends » refusé s'il est déjà pris.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where titre = 'B t’a passé un dossier') then raise exception 'ECHEC : dossier passé'; end if;
  if not exists (select 1 from public.notifications where titre = 'B a laissé une note' and regroupement = 'note:' || current_setting('test.projet')) then raise exception 'ECHEC : note laissée'; end if;
  perform public.clore_dossier(current_setting('test.dossier')::uuid, 'sans_suite');
  begin
    perform public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'formation');
    raise exception 'ECHEC : étape d''un dossier clos';
  exception when invalid_parameter_value then null; end;
  perform public.rouvrir_dossier(current_setting('test.dossier')::uuid);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.prendre_dossier(current_setting('test.dossier')::uuid);
    raise exception 'ECHEC : prendre un dossier déjà pris';
  exception when sqlstate 'BT001' then null; end;
end $$;

-- C, administrateur : peut faire avancer le dossier d'un autre (absence).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d4","role":"authenticated"}', true);
do $$ begin
  perform public.changer_etape_dossier(current_setting('test.dossier')::uuid, 'formation');
end $$;

-- Le formateur : ni clients, ni contacts, ni dossiers, ni notes ; rien ne se crée ; la recherche ne trouve rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.clients) or exists (select 1 from public.contacts) or exists (select 1 from public.dossiers) or exists (select 1 from public.dossiers_notes) then
    raise exception 'ECHEC : le formateur voit des dossiers ou des clients';
  end if;
  if exists (select 1 from public.rechercher('zebre') where sorte in ('dossier', 'client')) then raise exception 'ECHEC : recherche du formateur'; end if;
  begin
    perform public.creer_dossier('projet', 'Interdit', null, null, null);
    raise exception 'ECHEC : le formateur crée un dossier';
  exception when insufficient_privilege then null; end;
  begin
    perform public.enregistrer_client(null, 'Interdit', null, null, null, null, null, true, null, null);
    raise exception 'ECHEC : le formateur crée un client';
  exception when insufficient_privilege then null; end;
end $$;

-- La recherche du bureau trouve le dossier et le client, sans accents.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.rechercher('zebre agres') where sorte = 'dossier') <> 1 then raise exception 'ECHEC : recherche d''un dossier'; end if;
  if (select count(*) from public.rechercher('exempleville') where sorte = 'client') <> 1 then raise exception 'ECHEC : recherche d''un client'; end if;
  perform public.regler_notifications('{"dossiers": false}', true);
  if (select (telephone ->> 'dossiers')::boolean from public.preferences_notifications) is not false then raise exception 'ECHEC : réglage des dossiers'; end if;
end $$;
select 'ok : dossiers et clients vérifiés' as resultat;
rollback;
