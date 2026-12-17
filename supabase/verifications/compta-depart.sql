-- Vérification du départ de la compta (date et solde de la banque), dans une transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000c0b01', 'dep-t.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000c0b02', 'dep-s.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000c0b03', 'dep-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000c0b0101', '00000000-0000-4000-8000-0000000c0b01', 'dep-t.test@exemple.fr', 'T', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000c0b0201', '00000000-0000-4000-8000-0000000c0b02', 'dep-s.test@exemple.fr', 'S', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000c0b0301', '00000000-0000-4000-8000-0000000c0b03', 'dep-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- Une avance de 2025 entre en compta au départ (1er janvier 2026), sa date reste celle du ticket.
insert into public.frais (id, membre, montant, categorie, le, sans_justificatif) values
  ('00000000-0000-4000-8000-0000000cfb01', '00000000-0000-4000-8000-00000c0b0201', 60, 'autre', '2025-11-03', 'Achat avant l''ouverture du compte');
do $$ begin
  if not exists (select 1 from public.ecritures where source = 'frais' and source_id = '00000000-0000-4000-8000-0000000cfb01'
                 and exercice = 2026 and le = '2026-01-01' and piece_le = '2025-11-03') then
    raise exception 'ECHEC : avance d''avant le départ';
  end if;
  if exists (select 1 from public.exercices where annee = 2025) then raise exception 'ECHEC : exercice 2025 créé'; end if;
end $$;

set local role authenticated;
-- Le trésorier saisit le solde de départ, puis le corrige.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c0b01","role":"authenticated"}', true);
do $$ begin
  perform public.saisir_solde_depart(1500);
  perform public.saisir_solde_depart(1800.5);
  if (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source in ('a_nouveau', 'contrepassation') and l.compte = '512' and e.le = '2026-01-01'
        and (e.source = 'a_nouveau' or e.annule in (select id from public.ecritures where source = 'a_nouveau'))) <> 1800.5 then
    raise exception 'ECHEC : solde de départ';
  end if;
  if (select count(*) from public.ecritures where source = 'a_nouveau' and annulee_par is null) <> 1 then
    raise exception 'ECHEC : un seul solde de départ vivant';
  end if;
end $$;
-- Un membre du bureau qui ne rembourse pas, un formateur : non.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c0b02","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.saisir_solde_depart(10);
    raise exception 'ECHEC : solde saisi par un membre qui ne rembourse pas';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c0b03","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.saisir_solde_depart(10);
    raise exception 'ECHEC : solde saisi par un formateur';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set constraints all immediate;
select 'ok : départ de la compta vérifié' as resultat;
rollback;
