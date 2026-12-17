-- Vérification de la base comptable, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000c0a01', 'cpt-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000c0a02', 'cpt-t.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000c0a03', 'cpt-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000c0a0101', '00000000-0000-4000-8000-0000000c0a01', 'cpt-a.test@exemple.fr', 'A', 'Test', 'secretaire', true),
  ('00000000-0000-4000-8000-00000c0a0201', '00000000-0000-4000-8000-0000000c0a02', 'cpt-t.test@exemple.fr', 'T', 'Test', 'tresorier', false),
  ('00000000-0000-4000-8000-00000c0a0301', '00000000-0000-4000-8000-0000000c0a03', 'cpt-f.test@exemple.fr', 'F', 'Test', 'formateur', false);
insert into public.clients (id, nom, cree_par) values
  ('00000000-0000-4000-8000-0000000c1e01', 'SDIS Essai compta', '00000000-0000-4000-8000-00000c0a0101');
insert into public.dossiers (id, sorte, titre, client, etape, cree_par) values
  ('00000000-0000-4000-8000-0000000c0d01', 'affaire', 'Essai compta', '00000000-0000-4000-8000-0000000c1e01', 'facture', '00000000-0000-4000-8000-00000c0a0101');
insert into public.factures (id, dossier, objet, total, cree_par) values
  ('00000000-0000-4000-8000-0000000cf001', '00000000-0000-4000-8000-0000000c0d01', 'Formation VO', 1200, '00000000-0000-4000-8000-00000c0a0101'),
  ('00000000-0000-4000-8000-0000000cf002', '00000000-0000-4000-8000-0000000c0d01', 'Formation VO bis', 500, '00000000-0000-4000-8000-00000c0a0101');

-- Une facture validée passe sa vente ; payée, son paiement, lettré avec elle.
update public.factures set numero = 'F-2026-901', statut = 'validee', emis_le = '2026-03-10', client = '{"nom":"SDIS Essai compta"}'
  where id = '00000000-0000-4000-8000-0000000cf001';
update public.factures set statut = 'payee', payee_le = '2026-04-02', paiement = 'virement'
  where id = '00000000-0000-4000-8000-0000000cf001';
-- Une autre facture annulée par un avoir : l'avoir la solde.
update public.factures set numero = 'F-2026-902', statut = 'validee', emis_le = '2026-03-11', client = '{"nom":"SDIS Essai compta"}'
  where id = '00000000-0000-4000-8000-0000000cf002';
insert into public.avoirs (id, facture, motif, total, avis1_par) values
  ('00000000-0000-4000-8000-0000000ca001', '00000000-0000-4000-8000-0000000cf002', 'Essai d''avoir', 500, '00000000-0000-4000-8000-00000c0a0101');
update public.avoirs set numero = 'A-2026-901', statut = 'valide', emis_le = '2026-05-01', client = '{"nom":"SDIS Essai compta"}'
  where id = '00000000-0000-4000-8000-0000000ca001';
-- Un frais (dette envers le membre dès qu'il est envoyé) remboursé, rouvert (contre-passé), puis remboursé de nouveau.
insert into public.frais (id, membre, montant, categorie, le, justificatif) values
  ('00000000-0000-4000-8000-0000000cfa01', '00000000-0000-4000-8000-00000c0a0301', 42.50, 'carburant', '2026-06-01',
   '00000000-0000-4000-8000-00000c0a0301/00000000-0000-4000-8000-0000000cfa01/ticket.jpg');
update public.frais set etat = 'rembourse', rembourse_le = '2026-06-05' where id = '00000000-0000-4000-8000-0000000cfa01';
update public.frais set etat = 'envoye', rembourse_le = null where id = '00000000-0000-4000-8000-0000000cfa01';
update public.frais set etat = 'rembourse', rembourse_le = '2026-06-06' where id = '00000000-0000-4000-8000-0000000cfa01';
-- Un frais sans justificatif (avec sa raison), refusé ; un autre retiré par son auteur.
insert into public.frais (id, membre, montant, categorie, le, sans_justificatif) values
  ('00000000-0000-4000-8000-0000000cfa02', '00000000-0000-4000-8000-00000c0a0101', 12.00, 'peage', '2026-06-02', 'Péage sans ticket'),
  ('00000000-0000-4000-8000-0000000cfa03', '00000000-0000-4000-8000-00000c0a0101', 30.00, 'repas', '2026-06-03', 'Ticket perdu');
update public.frais set etat = 'refuse', motif_refus = 'Essai' where id = '00000000-0000-4000-8000-0000000cfa02';
delete from public.frais where id = '00000000-0000-4000-8000-0000000cfa03';
-- Un frais laissé à l'asso dès l'envoi (don), remis en attente par le trésorier, puis donné de nouveau.
insert into public.frais (id, membre, montant, categorie, le, sans_justificatif, etat) values
  ('00000000-0000-4000-8000-0000000cfa04', '00000000-0000-4000-8000-00000c0a0301', 20.00, 'repas', '2026-06-07', 'Ticket perdu', 'don');
update public.frais set etat = 'envoye' where id = '00000000-0000-4000-8000-0000000cfa04';
update public.frais set etat = 'don', traite_le = '2026-06-20 10:00+02' where id = '00000000-0000-4000-8000-0000000cfa04';
-- Un frais en attente que son auteur laissera à l'asso (plus bas, avec sa connexion).
insert into public.frais (id, membre, montant, categorie, le, sans_justificatif) values
  ('00000000-0000-4000-8000-0000000cfa05', '00000000-0000-4000-8000-00000c0a0301', 8.00, 'peage', '2026-06-08', 'Péage sans ticket');

do $$
declare
  v_n integer;
  v_min integer;
  v_max integer;
  v_l text[];
begin
  select count(*), min(numero), max(numero) into v_n, v_min, v_max from public.ecritures
  where source_id in ('00000000-0000-4000-8000-0000000cf001', '00000000-0000-4000-8000-0000000cf002',
                      '00000000-0000-4000-8000-0000000ca001', '00000000-0000-4000-8000-0000000cfa01');
  -- Vente, paiement, vente, avoir ; frais, remboursement, contre-passation, remboursement.
  if v_n <> 8 then raise exception 'ECHEC : % écritures au lieu de 8', v_n; end if;
  if (select max(numero) - min(numero) + 1 from public.ecritures where exercice = 2026 and numero >= v_min) <>
     (select count(*) from public.ecritures where exercice = 2026 and numero >= v_min) then
    raise exception 'ECHEC : numérotation avec un trou';
  end if;
  if exists (select 1 from public.ecritures e where e.exercice = 2026 and e.numero not between 1 and
             (select dernier_numero from public.exercices where annee = 2026)) then
    raise exception 'ECHEC : numéro hors du compteur';
  end if;
  -- Toutes équilibrées.
  if exists (select 1 from public.lignes_ecriture group by ecriture having sum(debit) <> sum(credit) or count(*) < 2) then
    raise exception 'ECHEC : écriture déséquilibrée';
  end if;
  -- La facture payée : 411 au débit (vente) et au crédit (paiement), même lettre.
  select array_agg(distinct l.lettre) into v_l from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
  where e.source_id = '00000000-0000-4000-8000-0000000cf001' and l.compte = '411';
  if cardinality(v_l) <> 1 or v_l[1] is null then raise exception 'ECHEC : paiement non lettré (%)', v_l; end if;
  -- La facture annulée et son avoir : même lettre.
  select array_agg(distinct l.lettre) into v_l from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
  where e.source_id in ('00000000-0000-4000-8000-0000000cf002', '00000000-0000-4000-8000-0000000ca001') and l.compte = '411';
  if cardinality(v_l) <> 1 or v_l[1] is null then raise exception 'ECHEC : avoir non lettré (%)', v_l; end if;
  -- Le frais remboursé : la dépense au 6251, la dette au 467 soldée et toute lettrée, la banque débitée une fois.
  if (select count(*) from public.ecritures where source = 'remboursement' and source_id = '00000000-0000-4000-8000-0000000cfa01' and annulee_par is null) <> 1
     or (select count(*) from public.ecritures where source = 'remboursement' and source_id = '00000000-0000-4000-8000-0000000cfa01' and annulee_par is not null) <> 1
     or (select count(*) from public.ecritures where source = 'contrepassation' and source_id = '00000000-0000-4000-8000-0000000cfa01') <> 1 then
    raise exception 'ECHEC : contre-passation du remboursement';
  end if;
  if (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where e.source_id = '00000000-0000-4000-8000-0000000cfa01' and l.compte = '6251') <> 42.50
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = '00000000-0000-4000-8000-0000000cfa01' and l.compte = '467') <> 0
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = '00000000-0000-4000-8000-0000000cfa01' and l.compte = '512') <> -42.50 then
    raise exception 'ECHEC : soldes du frais remboursé';
  end if;
  if exists (select 1 from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
             where e.source_id = '00000000-0000-4000-8000-0000000cfa01' and l.compte = '467' and l.lettre is null) then
    raise exception 'ECHEC : dette du frais non lettrée';
  end if;
  -- Le frais refusé et le frais retiré : écrits puis contre-passés, plus rien au 467 ni en charge.
  if (select count(*) from public.ecritures where source_id in ('00000000-0000-4000-8000-0000000cfa02', '00000000-0000-4000-8000-0000000cfa03')) <> 4
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id in ('00000000-0000-4000-8000-0000000cfa02', '00000000-0000-4000-8000-0000000cfa03') and l.compte in ('467', '6251', '6256')) <> 0 then
    raise exception 'ECHEC : frais refusé ou retiré';
  end if;
  if not exists (select 1 from public.ecritures where source = 'frais' and source_id = '00000000-0000-4000-8000-0000000cfa02' and libelle like '%sans justificatif') then
    raise exception 'ECHEC : frais sans justificatif non signalé';
  end if;
  -- Le don : frais, don, contre-passation, don ; la dette soldée et lettrée, 20 € de dons au 75412.
  if (select count(*) from public.ecritures where source_id = '00000000-0000-4000-8000-0000000cfa04') <> 4
     or (select sum(l.debit) - sum(l.credit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = '00000000-0000-4000-8000-0000000cfa04' and l.compte = '467') <> 0
     or (select sum(l.credit) - sum(l.debit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
         where e.source_id = '00000000-0000-4000-8000-0000000cfa04' and l.compte = '75412') <> 20
     or exists (select 1 from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
                where e.source_id = '00000000-0000-4000-8000-0000000cfa04' and l.compte = '467' and l.lettre is null) then
    raise exception 'ECHEC : frais laissé en don';
  end if;
  if (select le from public.ecritures where source = 'don' and source_id = '00000000-0000-4000-8000-0000000cfa04' and annulee_par is null) <> '2026-06-20' then
    raise exception 'ECHEC : date du don';
  end if;
  -- Un frais sans justificatif ni raison est refusé.
  begin
    insert into public.frais (membre, montant, categorie, le) values ('00000000-0000-4000-8000-00000c0a0101', 5, 'autre', '2026-06-04');
    raise exception 'ECHEC : frais sans justificatif ni raison';
  exception when check_violation then null; end;
  -- Le chiffre d'affaires net : 1 200 (la facture annulée ne compte plus).
  if (select sum(l.credit) - sum(l.debit) from public.lignes_ecriture l join public.ecritures e on e.id = l.ecriture
      where l.compte = '706' and e.source_id in ('00000000-0000-4000-8000-0000000cf001', '00000000-0000-4000-8000-0000000cf002',
                                                 '00000000-0000-4000-8000-0000000ca001')) <> 1200 then
    raise exception 'ECHEC : chiffre d''affaires';
  end if;
  -- Rien ne se modifie ni ne se supprime.
  begin
    update public.ecritures set libelle = 'Changé' where source_id = '00000000-0000-4000-8000-0000000cf001' and source = 'facture';
    raise exception 'ECHEC : écriture modifiée';
  exception when sqlstate 'BT010' then null; end;
  begin
    delete from public.ecritures where source_id = '00000000-0000-4000-8000-0000000cf001' and source = 'facture';
    raise exception 'ECHEC : écriture supprimée';
  exception when sqlstate 'BT010' then null; end;
  begin
    update public.lignes_ecriture set debit = 1 where compte = '706' and credit = 1200;
    raise exception 'ECHEC : ligne modifiée';
  exception when sqlstate 'BT010' then null; end;
  -- Une écriture déséquilibrée est refusée.
  begin
    perform public.passer_ecriture('OD', '2026-07-01', 'Essai déséquilibré', null, null, 'manuelle', null,
      '[{"compte":"512","debit":10},{"compte":"628","credit":9}]'::jsonb);
    set constraints all immediate;
    raise exception 'ECHEC : écriture déséquilibrée acceptée';
  exception when sqlstate 'BT011' then null; end;
end $$;
set constraints all deferred;

-- Un exercice clos ne reçoit plus rien : l'écriture passe au 1er janvier suivant.
update public.exercices set clos_le = now() where annee = 2026;
do $$
declare
  v_id uuid;
  v_e record;
begin
  v_id := public.passer_ecriture('OD', '2026-12-20', 'Essai après clôture', null, null, 'manuelle', null,
    '[{"compte":"512","debit":10},{"compte":"628","credit":10}]'::jsonb);
  select exercice, le into v_e from public.ecritures where id = v_id;
  if v_e.exercice <> 2027 or v_e.le <> '2027-01-01' then raise exception 'ECHEC : écriture dans un exercice clos'; end if;
end $$;

-- Droits : un formateur ne voit rien, le bureau voit tout ; personne n'écrit en direct.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c0a03","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.ecritures) <> 0 or (select count(*) from public.lignes_ecriture) <> 0
     or (select count(*) from public.comptes) <> 0 then
    raise exception 'ECHEC : un formateur voit la compta';
  end if;
end $$;
-- Le formateur laisse son frais à l'asso ; pas celui d'un autre.
do $$
begin
  perform public.donner_frais('00000000-0000-4000-8000-0000000cfa05');
  begin
    perform public.donner_frais('00000000-0000-4000-8000-0000000cfa02');
    raise exception 'ECHEC : don du frais d''un autre';
  exception when no_data_found then null; end;
end $$;
reset role;
do $$
begin
  if (select etat from public.frais where id = '00000000-0000-4000-8000-0000000cfa05') <> 'don'
     or not exists (select 1 from public.ecritures where source = 'don' and source_id = '00000000-0000-4000-8000-0000000cfa05' and annulee_par is null) then
    raise exception 'ECHEC : don par son auteur';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c0a02","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.ecritures where source_id = '00000000-0000-4000-8000-0000000cf001') <> 2 then
    raise exception 'ECHEC : le bureau ne voit pas la compta';
  end if;
  begin
    perform public.passer_ecriture('OD', '2026-07-01', 'Essai', null, null, 'manuelle', null,
      '[{"compte":"512","debit":10},{"compte":"628","credit":10}]'::jsonb);
    raise exception 'ECHEC : écriture passée par un membre en direct';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ecritures (exercice, numero, journal, le, libelle, source) values (2026, 999, 'OD', '2026-07-01', 'Essai', 'manuelle');
    raise exception 'ECHEC : insertion directe';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Les contrôles différés de tout ce qui précède (équilibre) passent.
set constraints all immediate;
select 'ok : base comptable vérifiée' as resultat;
rollback;
