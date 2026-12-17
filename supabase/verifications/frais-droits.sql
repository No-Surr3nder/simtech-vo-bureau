-- Vérification des frais (justificatifs, trésorier, formateurs), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000d1', 'frais-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d2', 'frais-t.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d3', 'frais-f.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000d4', 'frais-g.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-0000000000d1', 'frais-a.test@exemple.fr', 'A', 'Test', 'secretaire', true),
  ('00000000-0000-4000-8000-00000000d002', '00000000-0000-4000-8000-0000000000d2', 'frais-t.test@exemple.fr', 'T', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000d003', '00000000-0000-4000-8000-0000000000d3', 'frais-f.test@exemple.fr', 'F', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000d004', '00000000-0000-4000-8000-0000000000d4', 'frais-g.test@exemple.fr', 'G', 'Test', 'formateur', false);
set local role authenticated;

-- A crée une formation avec F dans l'équipe.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.s1', public.enregistrer_evenement(null, 'formation', 'Formation VO', (now() at time zone 'Europe/Paris')::date - 1, null,
    '08:30', '17:00', null, null, false, null, null)::text, true);
  perform public.composer_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000d003', false);
end $$;

-- F dépose son ticket et l'envoie ; il ne dépose pas chez un autre, ni n'envoie le ticket d'un autre.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
do $$ begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('justificatifs', '00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e001/ticket.jpg', auth.uid()::text, '{"size": 2000}');
  perform set_config('test.f1', public.declarer_frais('00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e001/ticket.jpg',
    42.5, 'peage', (now() at time zone 'Europe/Paris')::date - 1, current_setting('test.s1')::uuid, 'A6 aller-retour')::text, true);
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('justificatifs', '00000000-0000-4000-8000-00000000d001/00000000-0000-4000-8000-00000000e002/x.jpg', auth.uid()::text);
    raise exception 'ECHEC : F dépose chez A';
  exception when insufficient_privilege then null; end;
  begin
    perform public.declarer_frais('00000000-0000-4000-8000-00000000d001/00000000-0000-4000-8000-00000000e003/x.jpg', 10, 'repas', (now() at time zone 'Europe/Paris')::date, null, null);
    raise exception 'ECHEC : F envoie le ticket d''un autre';
  exception when no_data_found then null; end;
  begin
    perform public.declarer_frais('00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e001/ticket.jpg', 10, 'repas', (now() at time zone 'Europe/Paris')::date + 3, null, null);
    raise exception 'ECHEC : frais à une date à venir';
  exception when invalid_parameter_value then null; end;
  if (select count(*) from public.frais) <> 1 then raise exception 'ECHEC : F ne voit pas son frais'; end if;
  begin
    perform public.rembourser_frais(current_setting('test.f1')::uuid, null);
    raise exception 'ECHEC : F se rembourse';
  exception when insufficient_privilege then null; end;
  -- Sans justificatif : seulement avec sa raison.
  begin
    perform public.declarer_frais(null, 10, 'peage', (now() at time zone 'Europe/Paris')::date, null, null, ' ');
    raise exception 'ECHEC : frais sans justificatif ni raison';
  exception when sqlstate 'BT020' then null; end;
  perform set_config('test.f4', public.declarer_frais(null, 3.2, 'peage', (now() at time zone 'Europe/Paris')::date, null, null,
    'Péage sans ticket')::text, true);
  if (select sans_justificatif from public.frais where id = current_setting('test.f4')::uuid) <> 'Péage sans ticket' then
    raise exception 'ECHEC : raison du frais sans justificatif';
  end if;
end $$;

-- G (autre formateur) : ni le frais ni le ticket de F.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d4","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.frais) or exists (select 1 from storage.objects where bucket_id = 'justificatifs') then
    raise exception 'ECHEC : G voit les frais de F';
  end if;
  begin
    perform public.declarer_frais('00000000-0000-4000-8000-00000000d004/00000000-0000-4000-8000-00000000e004/x.jpg', 10, 'repas', (now() at time zone 'Europe/Paris')::date, current_setting('test.s1')::uuid, null);
    raise exception 'ECHEC : G rattache un frais à une session qui n''est pas la sienne';
  exception when no_data_found then null; end;
end $$;

-- Tous ceux qui remboursent sont prévenus : le trésorier et l'administrateur (les remboursements se partagent).
reset role;
do $$ begin
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000d002' and lien = '/frais/' || current_setting('test.f1') and categorie = 'frais') then
    raise exception 'ECHEC : trésorier non prévenu';
  end if;
  if not exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000d001' and lien = '/frais/' || current_setting('test.f1')) then
    raise exception 'ECHEC : administrateur non prévenu';
  end if;
  if exists (select 1 from public.notifications where membre = '00000000-0000-4000-8000-00000000d004' and lien = '/frais/' || current_setting('test.f1')) then
    raise exception 'ECHEC : un formateur prévenu d''un frais';
  end if;
end $$;
set local role authenticated;

-- T rembourse, puis « Annuler », puis refuse sans motif (refusé), avec motif, puis rembourse.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from storage.objects where bucket_id = 'justificatifs') then raise exception 'ECHEC : T ne lit pas le ticket'; end if;
  perform public.rembourser_frais(current_setting('test.f1')::uuid, null);
  perform public.rouvrir_frais(current_setting('test.f1')::uuid);
  if (select etat from public.frais where id = current_setting('test.f1')::uuid) <> 'envoye' then raise exception 'ECHEC : annuler le remboursement'; end if;
  begin
    perform public.refuser_frais(current_setting('test.f1')::uuid, ' ');
    raise exception 'ECHEC : refus sans motif';
  exception when invalid_parameter_value then null; end;
  perform public.rembourser_frais(current_setting('test.f1')::uuid, null);
  -- Ses propres frais : un autre les rembourse.
  insert into storage.objects (bucket_id, name, owner_id) values ('justificatifs', '00000000-0000-4000-8000-00000000d002/00000000-0000-4000-8000-00000000e005/t.pdf', auth.uid()::text);
  perform set_config('test.f2', public.declarer_frais('00000000-0000-4000-8000-00000000d002/00000000-0000-4000-8000-00000000e005/t.pdf', 12, 'repas', (now() at time zone 'Europe/Paris')::date, null, null)::text, true);
  begin
    perform public.rembourser_frais(current_setting('test.f2')::uuid, null);
    raise exception 'ECHEC : T se rembourse';
  exception when insufficient_privilege then null; end;
end $$;

-- A (administrateur) : prévenu du frais du trésorier, et le rembourse.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.notifications where lien = '/frais/' || current_setting('test.f2')) <> 1 then raise exception 'ECHEC : administrateur non prévenu'; end if;
  perform public.rembourser_frais(current_setting('test.f2')::uuid, null);
end $$;

-- F : prévenu du remboursement ; il ne peut plus retirer un frais traité, mais retire un frais pas encore traité.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
do $$ begin
  if not exists (select 1 from public.notifications where titre = 'Tes frais sont remboursés' and lien = '/frais/' || current_setting('test.f1')) then
    raise exception 'ECHEC : F non prévenu du remboursement';
  end if;
  begin
    perform public.annuler_frais(current_setting('test.f1')::uuid);
    raise exception 'ECHEC : F retire un frais remboursé';
  exception when no_data_found then null; end;
  insert into storage.objects (bucket_id, name, owner_id) values ('justificatifs', '00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e006/doublon.jpg', auth.uid()::text);
  perform set_config('test.f3', public.declarer_frais('00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e006/doublon.jpg', 5, 'autre', (now() at time zone 'Europe/Paris')::date, null, null)::text, true);
  if public.annuler_frais(current_setting('test.f3')::uuid) <> '00000000-0000-4000-8000-00000000d003/00000000-0000-4000-8000-00000000e006/doublon.jpg' then
    raise exception 'ECHEC : justificatif à effacer';
  end if;
  if public.annuler_frais(current_setting('test.f4')::uuid) is not null then
    raise exception 'ECHEC : frais sans justificatif retiré';
  end if;
  if (select count(*) from public.frais) <> 1 then raise exception 'ECHEC : frais retiré encore là'; end if;
end $$;

-- Les écritures de ces frais sont équilibrées (contrôles différés joués maintenant).
reset role;
set constraints all immediate;
select 'ok : frais vérifiés' as resultat;
rollback;
