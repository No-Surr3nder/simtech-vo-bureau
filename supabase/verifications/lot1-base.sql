-- Vérification du lot 1 (base), dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000001a1', 'l1-admin.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001a2', 'l1-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000001a3', 'l1-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000001a101', '00000000-0000-4000-8000-0000000001a1', 'l1-admin.test@exemple.fr', 'A', 'Test', 'secretaire', true),
  ('00000000-0000-4000-8000-00000001a201', '00000000-0000-4000-8000-0000000001a2', 'l1-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000001a301', '00000000-0000-4000-8000-0000000001a3', 'l1-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- Un formateur n'est jamais administrateur.
do $$
begin
  begin
    update public.membres set est_admin = true where id = '00000000-0000-4000-8000-00000001a301';
    raise exception 'ECHEC : un formateur devient administrateur';
  exception when check_violation then null; end;
end $$;

-- Le millième numéro garde ses quatre chiffres.
insert into public.numeros (serie, annee, dernier) values ('A', extract(year from (now() at time zone 'Europe/Paris'))::smallint, 999)
  on conflict (serie, annee) do update set dernier = 999;
do $$
begin
  if public.prochain_numero('A') <> 'A-' || extract(year from (now() at time zone 'Europe/Paris'))::int || '-1000' then
    raise exception 'ECHEC : millième numéro';
  end if;
  if public.prochain_numero('A') not like 'A-____-1001' then raise exception 'ECHEC : numéro suivant'; end if;
end $$;

-- Un dossier avec une pièce numérotée ne se supprime pas, même par un administrateur.
insert into public.dossiers (id, sorte, titre, cree_par) values
  ('00000000-0000-4000-8000-0000000d1a01', 'projet', 'Essai lot 1', '00000000-0000-4000-8000-00000001a101');
insert into public.devis (id, dossier, objet, cree_par, numero, statut) values
  ('00000000-0000-4000-8000-0000000de101', '00000000-0000-4000-8000-0000000d1a01', 'Essai', '00000000-0000-4000-8000-00000001a101', 'D-2026-901', 'valide');
insert into public.devis (id, dossier, objet, cree_par) values
  ('00000000-0000-4000-8000-0000000de102', '00000000-0000-4000-8000-0000000d1a01', 'Brouillon', '00000000-0000-4000-8000-00000001a101');

-- Le téléphone d'un membre retiré ne reçoit plus rien.
insert into public.abonnements_push (membre, endpoint, p256dh, auth) values
  ('00000000-0000-4000-8000-00000001a201', 'https://web.push.apple.com/essai-lot1', 'x', 'y');
insert into public.notifications (membre, categorie, titre, lien) values
  ('00000000-0000-4000-8000-00000001a201', 'taches', 'Essai lot 1', '/');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001a1","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.supprimer_dossier('00000000-0000-4000-8000-0000000d1a01');
    raise exception 'ECHEC : dossier avec pièce numérotée supprimé';
  exception when sqlstate 'BT007' then null; end;
  -- Un devis validé ne se modifie plus (le contrôle verrouille, puis refuse).
  begin
    perform public.enregistrer_lieu_devis('00000000-0000-4000-8000-0000000de101', 'Melun', null, null, null, null);
    raise exception 'ECHEC : devis validé modifié';
  exception when sqlstate 'BT002' then null; end;
  perform public.changer_acces_membre('00000000-0000-4000-8000-00000001a201', false);
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.abonnements_push where membre = '00000000-0000-4000-8000-00000001a201') then
    raise exception 'ECHEC : abonnement du membre retiré gardé';
  end if;
  if exists (select 1 from public.notifications_a_pousser() where titre = 'Essai lot 1') then
    raise exception 'ECHEC : notification poussée à un membre retiré';
  end if;
end $$;

-- La dépense de l'assistant : jamais notée par un formateur, plafonnée à 1 $ par question.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001a3","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.noter_assistant(1, 1, 0, 0, 5000000);
    raise exception 'ECHEC : un formateur note une dépense';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001a1","role":"authenticated"}', true);
do $$
begin
  perform public.noter_assistant(1, 1, 0, 0, 5000000);
  begin
    perform public.ranger_fichier_dossier('00000000-0000-4000-8000-0000000f1a01', '00000000-0000-4000-8000-0000000d1a01',
      '00000000-0000-4000-8000-0000000d1a01/00000000-0000-4000-8000-0000000f1a01/x.pdf', 'x.pdf', null, 3::smallint);
    raise exception 'ECHEC : rang de pièce sans mail accepté';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$
begin
  if (select max(cout_micro_usd) from public.assistant_usages where membre = '00000000-0000-4000-8000-00000001a101') <> 1000000 then
    raise exception 'ECHEC : plafond par question';
  end if;
end $$;

select 'ok : lot 1 (base) vérifié' as resultat;
rollback;
