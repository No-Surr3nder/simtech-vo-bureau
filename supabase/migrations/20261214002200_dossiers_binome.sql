-- Un dossier peut être suivi par deux membres du bureau : le responsable et un second membre
-- (« binôme »), qui a les mêmes droits et reçoit les mêmes alertes. Si l'un est absent (maladie,
-- travail), l'autre prend le relais sans rien demander. Le premier avis d'une pièce est celui de
-- l'un des deux ; le second avis vient toujours d'un autre membre du bureau.

alter table public.dossiers
  add column binome uuid references public.membres (id),
  add constraint dossiers_binome check (binome is null or binome is distinct from responsable);
create index dossiers_binome_idx on public.dossiers (binome) where binome is not null and clos_le is null;

-- Le responsable, le second membre (ou un administrateur) font avancer, passent ou closent le dossier.
create or replace function public.exiger_responsable_dossier(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.dossiers d where d.id = p_id) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if not public.est_admin() and not exists (
    select 1 from public.dossiers d where d.id = p_id and public.membre_courant_id() in (d.responsable, d.binome)
  ) then
    raise exception 'Seuls les membres qui suivent le dossier peuvent faire ça' using errcode = '42501';
  end if;
end $$;

-- Choisir le second membre du dossier (ou le retirer avec null).
create function public.choisir_binome(p_id uuid, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_resp uuid;
begin
  perform public.exiger_responsable_dossier(p_id);
  perform public.exiger_membre_actif(p_membre);
  if p_membre is not null and exists (select 1 from public.membres where id = p_membre and role = 'formateur') then
    raise exception 'Un dossier se suit entre membres du bureau' using errcode = '22023';
  end if;
  select responsable into v_resp from public.dossiers where id = p_id for update;
  if p_membre is not null and p_membre = v_resp then
    raise exception 'C''est déjà le responsable du dossier' using errcode = '22023';
  end if;
  update public.dossiers set binome = p_membre where id = p_id;
end $$;
revoke all on function public.choisir_binome(uuid, uuid) from public, anon;
grant execute on function public.choisir_binome(uuid, uuid) to authenticated;

-- « Je prends ce dossier » : le second membre qui le prend devient responsable (il n'est plus second).
create or replace function public.prendre_dossier(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_responsable uuid;
begin
  perform public.exiger_bureau();
  select responsable into v_responsable from public.dossiers where id = p_id for update;
  if not found then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if v_responsable is not null and v_responsable <> v_moi then
    raise exception 'Déjà pris' using errcode = 'BT001';
  end if;
  update public.dossiers set responsable = v_moi, binome = case when binome = v_moi then null else binome end
  where id = p_id and responsable is null;
end $$;

-- « Passer le dossier » : au second membre, les deux échangent leur place ; à un autre, il remplace le responsable.
create or replace function public.passer_dossier(p_id uuid, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
begin
  perform public.exiger_responsable_dossier(p_id);
  perform public.exiger_membre_actif(p_membre);
  if p_membre is not null and exists (select 1 from public.membres where id = p_membre and role = 'formateur') then
    raise exception 'Un dossier se confie à un membre du bureau' using errcode = '22023';
  end if;
  select responsable, binome into v_d from public.dossiers where id = p_id for update;
  if p_membre is not null and p_membre = v_d.binome then
    update public.dossiers set responsable = p_membre, binome = v_d.responsable where id = p_id;
  else
    update public.dossiers set responsable = p_membre, binome = case when p_membre is null then null else binome end where id = p_id;
  end if;
end $$;

-- Notifications des dossiers : confié, à prendre, passé, et maintenant « associé » (second membre).
create or replace function public.notifier_dossiers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lien text := '/dossiers/' || new.id;
  v_texte text;
  v_m record;
begin
  select coalesce(c.nom || ' · ', '') || new.titre into v_texte from (select 1) x left join public.clients c on c.id = new.client;
  if tg_op = 'INSERT' then
    if new.responsable is not null then
      perform public.notifier(new.responsable, 'dossiers', public.prenom_acteur() || ' t’a confié un dossier', v_texte, v_lien);
    else
      for v_m in select id from public.membres where actif and role <> 'formateur' loop
        perform public.notifier(v_m.id, 'dossiers', 'Nouveau dossier à prendre', v_texte, v_lien);
      end loop;
    end if;
  else
    if new.responsable is distinct from old.responsable and new.responsable is not null then
      perform public.notifier(new.responsable, 'dossiers', public.prenom_acteur() || ' t’a passé un dossier', v_texte, v_lien);
    end if;
    if new.binome is distinct from old.binome and new.binome is not null and new.binome is distinct from old.responsable then
      perform public.notifier(new.binome, 'dossiers', public.prenom_acteur() || ' te met en second sur un dossier', v_texte, v_lien);
    end if;
  end if;
  return new;
end $$;

-- Une note laissée : le responsable et le second membre sont prévenus.
create or replace function public.notifier_notes_dossier() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
begin
  select d.id, d.titre, d.responsable, d.binome into v_d from public.dossiers d where d.id = new.dossier;
  perform public.notifier(v_d.responsable, 'dossiers', public.prenom_acteur() || ' a laissé une note', v_d.titre || ' : ' || new.texte,
                          '/dossiers/' || v_d.id, 'note:' || v_d.id);
  perform public.notifier(v_d.binome, 'dossiers', public.prenom_acteur() || ' a laissé une note', v_d.titre || ' : ' || new.texte,
                          '/dossiers/' || v_d.id, 'note:' || v_d.id);
  return new;
end $$;

-- Le premier avis d'une pièce : le responsable ou le second membre du dossier.
create or replace function public.donner_avis_devis(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_d record;
  v_dos record;
  v_manques text[];
  v_numero text;
  v_texte text;
  v_lien text := '/devis/' || p_id;
  v_m record;
begin
  perform public.exiger_bureau();
  select * into v_d from public.devis where id = p_id for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  select d.responsable, d.binome, d.clos_le, c.nom, c.service, c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_dos
  from public.dossiers d join public.clients c on c.id = d.client where d.id = v_d.dossier;
  if v_dos.clos_le is not null then
    raise exception 'Le dossier est clos' using errcode = '22023';
  end if;
  if v_d.statut not in ('brouillon', 'premier_avis') then
    raise exception 'Ce devis est déjà validé' using errcode = 'BT002';
  end if;
  v_manques := public.manques_devis(p_id);
  if cardinality(v_manques) > 0 then
    raise exception 'Il manque : %', array_to_string(v_manques, ', ') using errcode = 'BT003';
  end if;
  v_texte := v_dos.nom || ' · ' || v_d.objet;

  if v_d.statut = 'brouillon' then
    if v_moi is distinct from v_dos.responsable and v_moi is distinct from v_dos.binome then
      raise exception 'Le premier avis est celui d''un membre qui suit le dossier' using errcode = '42501';
    end if;
    update public.devis set statut = 'premier_avis', avis1_par = v_moi, avis1_le = now() where id = p_id;
    for v_m in select id from public.membres where actif and role <> 'formateur' and id <> v_moi loop
      perform public.notifier(v_m.id, 'dossiers', public.prenom_acteur() || ' demande ton avis sur un devis', v_texte, v_lien, 'avis:' || p_id);
    end loop;
    return null;
  end if;

  if v_d.avis1_par = v_moi then
    raise exception 'Le deuxième avis vient d''un autre membre du bureau' using errcode = 'BT004';
  end if;
  v_numero := public.prochain_numero('D');
  update public.devis set
    statut = 'valide', avis2_par = v_moi, avis2_le = now(), numero = v_numero,
    emis_le = (now() at time zone 'Europe/Paris')::date,
    client = jsonb_build_object('nom', v_dos.nom, 'service', v_dos.service, 'adresse', v_dos.adresse, 'code_postal', v_dos.code_postal,
                                'ville', v_dos.ville, 'siret', v_dos.siret, 'personne_publique', v_dos.personne_publique)
  where id = p_id;
  -- Les autres demandes d'avis ne servent plus.
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
  perform public.notifier(v_d.avis1_par, 'dossiers', public.prenom_acteur() || ' a validé ton devis', v_numero || ' · ' || v_texte || ' : prêt à envoyer', v_lien);
  if v_dos.responsable is distinct from v_d.avis1_par then
    perform public.notifier(v_dos.responsable, 'dossiers', public.prenom_acteur() || ' a validé le devis', v_numero || ' · ' || v_texte, v_lien);
  end if;
  if v_dos.binome is not null and v_dos.binome is distinct from v_d.avis1_par then
    perform public.notifier(v_dos.binome, 'dossiers', public.prenom_acteur() || ' a validé le devis', v_numero || ' · ' || v_texte, v_lien);
  end if;
  return v_numero;
end $$;

create or replace function public.donner_avis_facture(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_f record;
  v_dos record;
  v_manques text[];
  v_numero text;
  v_texte text;
  v_lien text := '/factures/' || p_id;
  v_delai integer;
  v_m record;
begin
  perform public.exiger_bureau();
  select * into v_f from public.factures where id = p_id for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  select d.responsable, d.binome, d.clos_le, c.nom, c.service, c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_dos
  from public.dossiers d join public.clients c on c.id = d.client where d.id = v_f.dossier;
  if v_dos.clos_le is not null then
    raise exception 'Le dossier est clos' using errcode = '22023';
  end if;
  if v_f.statut not in ('brouillon', 'premier_avis') then
    raise exception 'Cette facture est déjà validée' using errcode = 'BT002';
  end if;
  v_manques := public.manques_facture(p_id);
  if cardinality(v_manques) > 0 then
    raise exception 'Il manque : %', array_to_string(v_manques, ', ') using errcode = 'BT003';
  end if;
  v_texte := v_dos.nom || ' · ' || v_f.objet;

  if v_f.statut = 'brouillon' then
    if v_moi is distinct from v_dos.responsable and v_moi is distinct from v_dos.binome then
      raise exception 'Le premier avis est celui d''un membre qui suit le dossier' using errcode = '42501';
    end if;
    update public.factures set statut = 'premier_avis', avis1_par = v_moi, avis1_le = now() where id = p_id;
    for v_m in select id from public.membres where actif and role <> 'formateur' and id <> v_moi loop
      perform public.notifier(v_m.id, 'dossiers', public.prenom_acteur() || ' demande ton avis sur une facture', v_texte, v_lien, 'avis:' || p_id);
    end loop;
    return null;
  end if;

  if v_f.avis1_par = v_moi then
    raise exception 'Le deuxième avis vient d''un autre membre du bureau' using errcode = 'BT004';
  end if;
  select coalesce((valeur #>> '{conditions_paiement,delai_jours}')::integer, 30) into v_delai from public.reglages where cle = 'identite';
  v_numero := public.prochain_numero('F');
  update public.factures set
    statut = 'validee', avis2_par = v_moi, avis2_le = now(), numero = v_numero,
    emis_le = (now() at time zone 'Europe/Paris')::date,
    echeance = (now() at time zone 'Europe/Paris')::date + coalesce(v_delai, 30),
    client = jsonb_build_object('nom', v_dos.nom, 'service', v_dos.service, 'adresse', v_dos.adresse, 'code_postal', v_dos.code_postal,
                                'ville', v_dos.ville, 'siret', v_dos.siret, 'personne_publique', v_dos.personne_publique)
  where id = p_id;
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
  perform public.notifier(v_f.avis1_par, 'dossiers', public.prenom_acteur() || ' a validé ta facture', v_numero || ' · ' || v_texte || ' : prête à envoyer', v_lien);
  if v_dos.responsable is distinct from v_f.avis1_par then
    perform public.notifier(v_dos.responsable, 'dossiers', public.prenom_acteur() || ' a validé la facture', v_numero || ' · ' || v_texte, v_lien);
  end if;
  if v_dos.binome is not null and v_dos.binome is distinct from v_f.avis1_par then
    perform public.notifier(v_dos.binome, 'dossiers', public.prenom_acteur() || ' a validé la facture', v_numero || ' · ' || v_texte, v_lien);
  end if;
  return v_numero;
end $$;
