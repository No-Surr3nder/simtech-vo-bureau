-- Vérification des dépenses de l'asso (saisie, correction, règlement, retrait, compta, droits), transaction annulée.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000d0e01', 'dep-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000d0e02', 'dep-b.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000d0e03', 'dep-c.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000d0e04', 'dep-t.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000d0e05', 'dep-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000d0e0101', '00000000-0000-4000-8000-0000000d0e01', 'dep-a.test@exemple.fr', 'A', 'Test', 'president', true),
  ('00000000-0000-4000-8000-00000d0e0201', '00000000-0000-4000-8000-0000000d0e02', 'dep-b.test@exemple.fr', 'B', 'Test', 'vice_president', false),
  ('00000000-0000-4000-8000-00000d0e0301', '00000000-0000-4000-8000-0000000d0e03', 'dep-c.test@exemple.fr', 'C', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000d0e0401', '00000000-0000-4000-8000-0000000d0e04', 'dep-t.test@exemple.fr', 'T', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000d0e0501', '00000000-0000-4000-8000-0000000d0e05', 'dep-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
set local role authenticated;

-- B (bureau) : une dépense avec sa facture, payée ; une autre sans facture (avec la raison), pas encore payée.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d0e02","role":"authenticated"}', true);
do $$ begin
  insert into storage.objects (bucket_id, name, owner_id) values ('depenses', '00000000-0000-4000-8000-0000000d0f01/facture.pdf', auth.uid()::text);
  perform set_config('test.d1', public.enregistrer_depense(null, 'Hébergeur Essai', 'Hébergement du site', 'abonnements', 9.99, '2026-02-01', 'FA-1',
    '00000000-0000-4000-8000-0000000d0f01/facture.pdf', null, '2026-02-01', 'prelevement', null)::text, true);
  perform set_config('test.d2', public.enregistrer_depense(null, ' hébergeur essai ', 'Nom de domaine', 'abonnements', 15, '2026-02-03', null,
    null, 'Facture introuvable', null, null, null)::text, true);
  begin
    perform public.enregistrer_depense(null, 'Autre', 'Sans raison', 'autre', 5, '2026-02-03', null, null, ' ', null, null, null);
    raise exception 'ECHEC : dépense sans facture ni raison';
  exception when sqlstate 'BT020' then null; end;
  begin
    perform public.enregistrer_depense(null, 'Autre', 'Facture d''un autre', 'autre', 5, '2026-02-03', null, '00000000-0000-4000-8000-0000000d0f09/x.pdf', null, null, null, null);
    raise exception 'ECHEC : facture absente du tiroir';
  exception when no_data_found then null; end;
  if (select count(*) from public.fournisseurs where lower(btrim(nom)) = 'hébergeur essai') <> 1 then raise exception 'ECHEC : fournisseur en double'; end if;
  -- B corrige sa dépense : 12 € au lieu de 9,99 € ; règle puis « dé-règle » la seconde.
  perform public.enregistrer_depense(current_setting('test.d1')::uuid, 'Hébergeur Essai', 'Hébergement du site', 'abonnements', 12, '2026-02-01', 'FA-1',
    '00000000-0000-4000-8000-0000000d0f01/facture.pdf', null, '2026-02-01', 'prelevement', null);
  perform public.regler_depense(current_setting('test.d2')::uuid, '2026-02-10', 'carte');
  perform public.regler_depense(current_setting('test.d2')::uuid, null, null);
end $$;

-- C (bureau, ni auteur ni trésorier) ne corrige pas ; F (formateur) ne voit ni ne saisit rien.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d0e03","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.depenses where id in (current_setting('test.d1')::uuid, current_setting('test.d2')::uuid)) <> 2 then
    raise exception 'ECHEC : C ne voit pas les dépenses';
  end if;
  begin
    perform public.retirer_depense(current_setting('test.d1')::uuid);
    raise exception 'ECHEC : C retire la dépense d''un autre';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d0e05","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.depenses) or exists (select 1 from public.fournisseurs) or exists (select 1 from storage.objects where bucket_id = 'depenses') then
    raise exception 'ECHEC : un formateur voit les dépenses';
  end if;
  begin
    perform public.enregistrer_depense(null, 'X', 'Y', 'autre', 5, '2026-02-03', null, null, 'Raison', null, null, null);
    raise exception 'ECHEC : un formateur saisit une dépense';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('depenses', '00000000-0000-4000-8000-0000000d0f02/x.pdf', auth.uid()::text);
    raise exception 'ECHEC : un formateur dépose une facture';
  exception when insufficient_privilege then null; end;
end $$;

-- T (trésorier) retire la seconde : sa compta est contre-passée.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d0e04","role":"authenticated"}', true);
do $$ begin
  if public.retirer_depense(current_setting('test.d2')::uuid) is not null then raise exception 'ECHEC : chemin d''une dépense sans facture'; end if;
end $$;
reset role;

do $$ begin
  -- La première : charge au 651 de 12 €, dette au fournisseur soldée et lettrée, 12 € sortis de la banque.
  if (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source_id = current_setting('test.d1')::uuid and l.compte = '651') <> 12
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = current_setting('test.d1')::uuid and l.compte = '401') <> 0
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = current_setting('test.d1')::uuid and l.compte = '512') <> -12
     or exists (select 1 from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
                where e.source_id = current_setting('test.d1')::uuid and l.compte = '401' and l.lettre is null) then
    raise exception 'ECHEC : compta de la dépense corrigée';
  end if;
  if not exists (select 1 from public.ecritures where source = 'depense' and source_id = current_setting('test.d1')::uuid and annulee_par is null
                 and journal = 'AC' and piece_ref = 'FA-1') then
    raise exception 'ECHEC : écriture d''achat';
  end if;
  -- La seconde, retirée : plus rien nulle part.
  if (select coalesce(sum(l.debit) - sum(l.credit), 0) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source_id = current_setting('test.d2')::uuid and l.compte in ('651', '401', '512')) <> 0
     or not exists (select 1 from public.ecritures where source_id = current_setting('test.d2')::uuid and libelle like '%sans justificatif') then
    raise exception 'ECHEC : dépense retirée';
  end if;
  -- Le trésorier et l'administrateur ont été prévenus de la dépense de B ; pas C (ni B lui-même).
  if (select count(distinct membre) from public.notifications where lien = '/depenses/' || current_setting('test.d1')
      and membre in ('00000000-0000-4000-8000-00000d0e0101', '00000000-0000-4000-8000-00000d0e0401')) <> 2
     or exists (select 1 from public.notifications where lien = '/depenses/' || current_setting('test.d1')
                and membre in ('00000000-0000-4000-8000-00000d0e0201', '00000000-0000-4000-8000-00000d0e0301')) then
    raise exception 'ECHEC : qui est prévenu d''une dépense';
  end if;
end $$;

set constraints all immediate;
select 'ok : dépenses vérifiées' as resultat;
rollback;
