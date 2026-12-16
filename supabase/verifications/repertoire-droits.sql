-- Vérification du répertoire (contacts hors client), dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e7', 'rep-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e8', 'rep-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role) values
  ('00000000-0000-4000-8000-00000000e701', '00000000-0000-4000-8000-0000000000e7', 'rep-a.test@exemple.fr', 'A', 'Test', 'secretaire'),
  ('00000000-0000-4000-8000-00000000e801', '00000000-0000-4000-8000-0000000000e8', 'rep-f.test@exemple.fr', 'F', 'Test', 'formateur');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e7","role":"authenticated"}', true);
do $$
declare v_c uuid; v_client uuid;
begin
  -- Une personne hors client : une marque, avec sa structure et une note.
  v_c := public.enregistrer_contact(null, null, 'Paul', 'Essai', 'Responsable formation', ' Paul@Exemple.FR ', '01 02 03 04 05',
                                    null, 'fabricant', 'Marque Essai', 'Vu au salon');
  perform set_config('test.contact', v_c::text, true);
  if (select row(categorie, organisme, email, note, client) from public.contacts where id = v_c)
     is distinct from row('fabricant'::text, 'Marque Essai'::text, 'paul@exemple.fr'::text, 'Vu au salon'::text, null::uuid) then
    raise exception 'ECHEC : contact hors client mal rangé';
  end if;
  -- Sans catégorie ni client : « autre ».
  if (select categorie from public.contacts where id = public.enregistrer_contact(null, null, null, 'Sans', null, null, null)) <> 'autre' then
    raise exception 'ECHEC : catégorie par défaut';
  end if;
  -- « client » sans client : refusé.
  begin
    perform public.enregistrer_contact(null, null, null, 'Perdu', null, null, null, null, 'client');
    raise exception 'ECHEC : client sans client accepté';
  exception when invalid_parameter_value then null; end;
  -- Un champ non passé (null) garde sa valeur : structure et note restent.
  v_client := public.enregistrer_client(null, 'SDIS Répertoire (essai)', null, null, null, null, null, true, false, null);
  perform public.enregistrer_contact(v_c, null, 'Paul', 'Essai', 'Chef', 'paul@exemple.fr', null, null, 'pompier', null, null);
  if (select row(categorie, organisme, note, fonction) from public.contacts where id = v_c)
     is distinct from row('pompier'::text, 'Marque Essai'::text, 'Vu au salon'::text, 'Chef'::text) then
    raise exception 'ECHEC : champs non passés effacés';
  end if;
  -- Rattacher à un client : la structure s'efface, la note reste.
  perform public.enregistrer_contact(v_c, v_client, 'Paul', 'Essai', 'Chef', 'paul@exemple.fr', null, null, 'client', 'Ignoré', null);
  if (select row(categorie, client, organisme, note) from public.contacts where id = v_c)
     is distinct from row('client'::text, v_client, null::text, 'Vu au salon'::text) then
    raise exception 'ECHEC : rattachement au client';
  end if;
  -- Une chaîne vide efface la note.
  perform public.enregistrer_contact(v_c, v_client, 'Paul', 'Essai', 'Chef', 'paul@exemple.fr', null, null, 'client', null, '');
  if (select note from public.contacts where id = v_c) is not null then raise exception 'ECHEC : note non effacée'; end if;
  -- Une catégorie inconnue est refusée par la base.
  begin
    perform public.enregistrer_contact(null, null, null, 'Bizarre', null, null, null, null, 'ami');
    raise exception 'ECHEC : catégorie inconnue acceptée';
  exception when check_violation then null; end;
  -- La recherche le trouve.
  if not exists (select 1 from public.rechercher('essai paul') where sorte = 'contact' and id = v_c) then
    raise exception 'ECHEC : recherche du contact';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e8","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.contacts) then raise exception 'ECHEC : un formateur lit le répertoire'; end if;
  if exists (select 1 from public.rechercher('essai paul') where sorte = 'contact') then raise exception 'ECHEC : un formateur trouve un contact'; end if;
  begin
    perform public.enregistrer_contact(null, null, null, 'Intrus', null, null, null, null, 'autre');
    raise exception 'ECHEC : un formateur ajoute un contact';
  exception when insufficient_privilege then null; end;
  begin
    perform public.retirer_contact(current_setting('test.contact')::uuid);
    raise exception 'ECHEC : un formateur retire un contact';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : répertoire vérifié' as resultat;
rollback;
