-- Vérification des comptes de l'assistant, dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a7', 'ia-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a8', 'ia-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a9', 'ia-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000a701', '00000000-0000-4000-8000-0000000000a7', 'ia-a.test@exemple.fr', 'A', 'Test', 'secretaire', true),
  ('00000000-0000-4000-8000-00000000a801', '00000000-0000-4000-8000-0000000000a8', 'ia-b.test@exemple.fr', 'B', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000000a901', '00000000-0000-4000-8000-0000000000a9', 'ia-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
-- On part des réglages par défaut (la production a peut-être déjà activé la banque ou changé le plafond).
delete from public.reglages where cle = 'assistant';
set local role authenticated;
-- Un formateur n'a pas l'assistant : il ne note aucune dépense.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a9","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.noter_assistant(1000, 200, 0, 0, 8000);
    raise exception 'ECHEC : un formateur note une dépense';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
declare v jsonb;
begin
  perform public.noter_assistant(1000, 200, 0, 0, 8000);
  v := public.assistant_etat();
  if (v ->> 'questions_24h')::int <> 1 or not (v ->> 'possible')::boolean then raise exception 'ECHEC : état après une question %', v; end if;
  if (select count(*) from public.assistant_usages) <> 1 then raise exception 'ECHEC : B ne voit pas sa question'; end if;
  begin
    perform public.regler_assistant(false, 10);
    raise exception 'ECHEC : un non-administrateur règle l''assistant';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.assistant_usages (membre, entree, sortie, cout_micro_usd) values ('00000000-0000-4000-8000-00000000a801', 1, 1, 0);
    raise exception 'ECHEC : écriture directe';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a7","role":"authenticated"}', true);
do $$
declare v jsonb;
begin
  if (select count(*) from public.assistant_usages where membre = '00000000-0000-4000-8000-00000000a801') <> 1 then raise exception 'ECHEC : l''administrateur ne voit pas les comptes'; end if;
  perform public.regler_assistant(true, 0);
  v := public.assistant_etat();
  if (v ->> 'possible')::boolean or v ->> 'raison' <> 'plafond' then raise exception 'ECHEC : plafond atteint non vu %', v; end if;
  perform public.regler_assistant(false, 20);
  if (public.assistant_etat() ->> 'raison') <> 'arrete' then raise exception 'ECHEC : arrêt non vu'; end if;
  -- La banque : coupée au départ ; un administrateur l'active ; l'ancien appel (sans p_banque) la garde.
  if (public.assistant_etat() ->> 'banque')::boolean then raise exception 'ECHEC : banque active au départ'; end if;
  perform public.regler_assistant(true, 20, true);
  if not (public.assistant_etat() ->> 'banque')::boolean then raise exception 'ECHEC : banque non activée'; end if;
  perform public.regler_assistant(true, 30);
  v := public.assistant_etat();
  if not (v ->> 'banque')::boolean or (v ->> 'plafond_usd')::numeric <> 30 then raise exception 'ECHEC : l''ancien appel efface la banque %', v; end if;
  perform public.regler_assistant(true, 30, false);
  if (public.assistant_etat() ->> 'banque')::boolean then raise exception 'ECHEC : banque non coupée'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.regler_assistant(true, 20, true);
    raise exception 'ECHEC : un non-administrateur active la banque';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : comptes de l''assistant vérifiés' as resultat;
rollback;
