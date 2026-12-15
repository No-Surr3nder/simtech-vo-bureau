-- Vérification des supports (bibliothèque, tiroir, équipe), dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'sup-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b2', 'sup-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b3', 'sup-f.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b4', 'sup-g.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-0000000000b1', 'sup-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-0000000000b2', 'sup-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000b003', '00000000-0000-4000-8000-0000000000b3', 'sup-f.test@exemple.fr', 'F', 'Test', 'formateur', false),
  ('00000000-0000-4000-8000-00000000b004', '00000000-0000-4000-8000-0000000000b4', 'sup-g.test@exemple.fr', 'G', 'Test', 'formateur', false);

-- A crée une formation avec F dans l'équipe, dépose un fichier et l'inscrit pour la formation.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  perform set_config('test.s1', public.enregistrer_evenement(null, 'formation', 'Formation VO', (now() at time zone 'Europe/Paris')::date + 2, null,
    '08:30', '17:00', null, null, false, null, null)::text, true);
  perform public.composer_equipe(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000b003', false);
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('supports', '00000000-0000-4000-8000-00000000c001/cours-vo.pptx', auth.uid()::text, '{"size": 1234, "mimetype": "application/vnd.ms-powerpoint"}');
  perform public.ajouter_support('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c001/cours-vo.pptx', ' Cours VO ', current_setting('test.s1')::uuid);
  if (select taille from public.supports where id = '00000000-0000-4000-8000-00000000c001') <> 1234
     or (select titre from public.supports where id = '00000000-0000-4000-8000-00000000c001') <> 'Cours VO'
     or (select nom_fichier from public.supports where id = '00000000-0000-4000-8000-00000000c001') <> 'cours-vo.pptx' then
    raise exception 'ECHEC : support mal inscrit';
  end if;
  -- Un chemin qui ne commence pas par l'identifiant est refusé.
  begin
    perform public.ajouter_support('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-00000000c001/cours-vo.pptx', 'Copie', null);
    raise exception 'ECHEC : chemin d''un autre support accepté';
  exception when invalid_parameter_value then null; end;
  -- Un fichier hors du bon format de chemin ne se dépose pas.
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('supports', 'ailleurs/fichier.pdf', auth.uid()::text);
    raise exception 'ECHEC : dépôt hors format';
  exception when insufficient_privilege then null; end;
end $$;

-- B (bureau) ne peut pas inscrire le fichier déposé par quelqu'un d'autre.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('supports', '00000000-0000-4000-8000-00000000c003/plan.pdf', '00000000-0000-4000-8000-0000000000b1', '{"size": 10}');
  begin
    perform public.ajouter_support('00000000-0000-4000-8000-00000000c003', '00000000-0000-4000-8000-00000000c003/plan.pdf', 'Plan', null);
    raise exception 'ECHEC : B inscrit le fichier d''un autre';
  exception when no_data_found then null; end;
  if (select count(*) from public.supports) < 1 then raise exception 'ECHEC : B ne voit pas la bibliothèque'; end if;
end $$;

-- F (dans l'équipe) voit le support et son fichier ; il ne dépose ni n'inscrit rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mes_supports()) <> 1 or (select evenement::text from public.mes_supports()) <> current_setting('test.s1') then
    raise exception 'ECHEC : supports de F';
  end if;
  if not exists (select 1 from public.supports where id = '00000000-0000-4000-8000-00000000c001') then raise exception 'ECHEC : F ne voit pas le support'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'supports' and name = '00000000-0000-4000-8000-00000000c001/cours-vo.pptx') then
    raise exception 'ECHEC : F ne lit pas le fichier';
  end if;
  if exists (select 1 from public.supports_sessions) then raise exception 'ECHEC : F lit les choix du bureau'; end if;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('supports', '00000000-0000-4000-8000-00000000c004/x.pdf', auth.uid()::text);
    raise exception 'ECHEC : F dépose un fichier';
  exception when insufficient_privilege then null; end;
  begin
    perform public.retirer_support('00000000-0000-4000-8000-00000000c001');
    raise exception 'ECHEC : F retire un support';
  exception when insufficient_privilege then null; end;
  begin
    perform public.lier_support(current_setting('test.s1')::uuid, '00000000-0000-4000-8000-00000000c001');
    raise exception 'ECHEC : F choisit un support';
  exception when insufficient_privilege then null; end;
end $$;

-- G (formateur hors équipe) : rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b4","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mes_supports()) or exists (select 1 from public.supports)
     or exists (select 1 from storage.objects where bucket_id = 'supports') then
    raise exception 'ECHEC : G voit les supports d''une autre équipe';
  end if;
end $$;

-- F a été prévenu, vers sa fiche de session.
reset role;
do $$ begin
  if (select lien from public.notifications where membre = '00000000-0000-4000-8000-00000000b003' and regroupement = 'supports:' || current_setting('test.s1'))
     <> '/sessions/' || current_setting('test.s1') then
    raise exception 'ECHEC : F non prévenu du nouveau support';
  end if;
end $$;

-- A retire le support : F ne le voit plus, et le fichier n'est plus lisible.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  if public.retirer_support('00000000-0000-4000-8000-00000000c001') <> '00000000-0000-4000-8000-00000000c001/cours-vo.pptx' then
    raise exception 'ECHEC : chemin à effacer';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.mes_supports()) or exists (select 1 from storage.objects where bucket_id = 'supports') then
    raise exception 'ECHEC : F voit encore le support retiré';
  end if;
end $$;

select 'ok : supports vérifiés' as resultat;
rollback;
