-- Vérification des sessions (équipe, accès formateur), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'ses-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'ses-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'ses-f.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a4', 'ses-g.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a5', 'ses-c.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-0000000000a1', 'ses-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000a002', '00000000-0000-4000-8000-0000000000a2', 'ses-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000a003', '00000000-0000-4000-8000-0000000000a3', 'ses-f.test@exemple.fr', 'F', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000a004', '00000000-0000-4000-8000-0000000000a4', 'ses-g.test@exemple.fr', 'G', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000a005', '00000000-0000-4000-8000-0000000000a5', 'ses-c.test@exemple.fr', 'C', 'Test', 'membre_bureau', false);

-- A crée deux formations (dans un dossier client), compose l'équipe de la première : B responsable, F formateur.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.client', public.enregistrer_client(null, 'SDIS Session (essai)', null, null, null, null, null, true, false, null)::text, true);
  perform set_config('test.dossier', public.creer_dossier('affaire', 'Formation essai', current_setting('test.client')::uuid, '00000000-0000-4000-8000-00000000a001', null)::text, true);
  perform set_config('test.s1', public.enregistrer_evenement(null, 'formation', 'Formation VO', (now() at time zone 'Europe/Paris')::date + 1, null,
    '08:30', '17:00', 'CIS (essai)', 'Note interne : prix négocié', false, null, current_setting('test.dossier')::uuid)::text, true);
  perform set_config('test.s2', public.enregistrer_evenement(null, 'formation', 'Autre formation', (now() at time zone 'Europe/Paris')::date + 3, null,
    null, null, null, null, false, null, null)::text, true);
  perform public.composer_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000a003', false);
  perform public.composer_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000a002', true);
  perform public.composer_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000a001', true);
  if (select count(*) from public.equipes where evenement = current_setting('test.s1')::uuid and responsable) <> 1
     or not (select responsable from public.equipes where evenement = current_setting('test.s1')::uuid and membre = '00000000-0000-4000-8000-00000000a001') then
    raise exception 'ECHEC : un seul responsable';
  end if;
  perform public.regler_session(current_setting('test.s1')::uuid, 12::smallint, 'Rendez-vous 8 h 15 au portail');
end $$;

-- F (formateur) : sa session seulement, ce qu'il lui faut seulement ; il ne compose rien et ne lit pas l'agenda.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
do $$
declare
  s record;
begin
  if (select count(*) from public.mes_sessions()) <> 1 then raise exception 'ECHEC : F voit % sessions', (select count(*) from public.mes_sessions()); end if;
  select * into s from public.mes_sessions();
  if s.client <> 'SDIS Session (essai)' or s.stagiaires <> 12 or s.consignes is null or s.responsable
     or jsonb_array_length(s.equipe) <> 3 or (s.equipe -> 0 ->> 'responsable')::boolean is not true then
    raise exception 'ECHEC : session de F incomplète';
  end if;
  if exists (select 1 from public.evenements) or exists (select 1 from public.equipes) then raise exception 'ECHEC : F lit l''agenda'; end if;
  begin
    perform public.composer_equipe(current_setting('test.s2')::uuid, '00000000-0000-4000-8000-00000000a003', true);
    raise exception 'ECHEC : F compose une équipe';
  exception when insufficient_privilege then null; end;
  begin
    perform public.regler_session(current_setting('test.s1')::uuid, 1::smallint, 'x');
    raise exception 'ECHEC : F règle une session';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mes_sessions()) then raise exception 'ECHEC : G voit la session de F'; end if;
end $$;

-- Notifications et rappels de la veille : F (fiche de session), B (agenda).
reset role;
do $$ begin
  if (select lien from public.notifications where membre = '00000000-0000-4000-8000-00000000a003' and regroupement like 'equipe:%') <> '/sessions/' || current_setting('test.s1') then
    raise exception 'ECHEC : F prévenu vers sa session';
  end if;
  if (select lien from public.notifications where membre = '00000000-0000-4000-8000-00000000a002' and regroupement like 'equipe:%') <> '/agenda/' || current_setting('test.s1') then
    raise exception 'ECHEC : B prévenu vers l''agenda';
  end if;
  perform public.generer_rappels();
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000a003' and regroupement like 'rappel:' || current_setting('test.s1') || '%') then
    raise exception 'ECHEC : F sans rappel la veille';
  end if;
  if exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000a004' and regroupement like 'rappel:%') then
    raise exception 'ECHEC : G rappelé pour une session qui n''est pas la sienne';
  end if;
  if exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000a005' and regroupement like 'rappel:' || current_setting('test.s1') || '%') then
    raise exception 'ECHEC : C (bureau, hors équipe) rappelé pour la formation';
  end if;
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000a002' and regroupement like 'rappel:' || current_setting('test.s1') || '%') then
    raise exception 'ECHEC : B (équipe) sans rappel';
  end if;
end $$;

-- A retire F : F ne voit plus rien.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  perform public.retirer_de_l_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000a003');
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mes_sessions()) then raise exception 'ECHEC : F voit encore la session'; end if;
end $$;

select 'ok : sessions vérifiées' as resultat;
rollback;
