-- Lot 1 de l'audit : la base se protège des gestes simultanés et ferme quelques portes.

-- 1. Les pièces : les contrôles verrouillent la pièce jusqu'à la fin de la transaction. Un « Enregistrer »
--    lancé au moment où un autre membre donne le second avis attend, puis voit la pièce validée et
--    s'arrête : jamais de pièce numérotée qui repasse en brouillon (et donc jamais de trou).
create or replace function public.exiger_auteur_devis(p_devis uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_dossier uuid;
  v_statut public.statut_devis;
begin
  select dossier, statut into v_dossier, v_statut from public.devis where id = p_devis for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_dossier);
  if v_statut not in ('brouillon', 'premier_avis') then
    raise exception 'Un devis validé ne se modifie plus' using errcode = 'BT002';
  end if;
  return v_dossier;
end $$;

create or replace function public.exiger_auteur_facture(p_facture uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_dossier uuid;
  v_statut public.statut_facture;
begin
  select dossier, statut into v_dossier, v_statut from public.factures where id = p_facture for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_dossier);
  if v_statut not in ('brouillon', 'premier_avis') then
    raise exception 'Une facture validée ne se modifie plus' using errcode = 'BT002';
  end if;
  return v_dossier;
end $$;

create or replace function public.exiger_suite_facture(p_id uuid, p_statuts public.statut_facture[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_f record;
begin
  select dossier, statut into v_f from public.factures where id = p_id for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_f.dossier);
  if not (v_f.statut = any (p_statuts)) then
    raise exception 'Pas possible à cette étape de la facture' using errcode = 'BT006';
  end if;
end $$;

create or replace function public.exiger_envoi_facture(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_suite_facture(p_id, array['validee', 'envoyee']::public.statut_facture[]);
end $$;

create or replace function public.exiger_envoi_devis(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
begin
  select dossier, statut into v_d from public.devis where id = p_id for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_d.dossier);
  if v_d.statut not in ('valide', 'envoye') then
    raise exception 'Seul un devis validé s''envoie' using errcode = 'BT006';
  end if;
end $$;

create or replace function public.exiger_envoi_avoir(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a record;
begin
  select a.statut, f.dossier into v_a from public.avoirs a join public.factures f on f.id = a.facture where a.id = p_id for update of a;
  if not found then
    raise exception 'Avoir introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_a.dossier);
  if v_a.statut not in ('valide', 'envoye') then
    raise exception 'Seul un avoir validé s''envoie' using errcode = 'BT006';
  end if;
end $$;

-- Une facture se prépare une seule fois par devis, même à deux au même instant.
create or replace function public.creer_facture(p_devis uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
  v_f record;
  v_id uuid;
begin
  select v.id, v.dossier, v.statut, v.objet, v.total into v_d from public.devis v where v.id = p_devis for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_d.dossier);
  if v_d.statut <> 'accepte' then
    raise exception 'Une facture se prépare depuis un devis accepté' using errcode = 'BT006';
  end if;
  if exists (select 1 from public.factures where devis = p_devis and statut <> 'annulee') then
    raise exception 'Ce devis a déjà sa facture' using errcode = 'BT001';
  end if;
  select e.jour, coalesce(e.jour_fin, e.jour) as fin into v_f from public.evenements e
  where e.dossier = v_d.dossier and e.sorte = 'formation' and e.annule_le is null order by e.jour limit 1;
  insert into public.factures (dossier, devis, objet, prestation_du, prestation_au, total, cree_par)
  values (v_d.dossier, p_devis, v_d.objet, v_f.jour, v_f.fin, v_d.total, public.membre_courant_id())
  returning id into v_id;
  insert into public.factures_lignes (facture, ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix)
  select v_id, l.ordre, l.code, l.libelle, l.detail, l.unite, l.stagiaires, l.jours, l.quantite, l.prix
  from public.devis_lignes l where l.devis = p_devis;
  update public.dossiers set etape = 'facture', etape_le = now() where id = v_d.dossier and etape in ('devis', 'formation');
  return v_id;
end $$;

-- L'avoir verrouille la facture qu'il annule : un « payée » simultané ne la fait pas revivre.
create or replace function public.valider_avoir(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_a record;
  v_statut_facture public.statut_facture;
  v_numero text;
  v_dossier uuid;
  v_facture text;
begin
  perform public.exiger_bureau();
  select * into v_a from public.avoirs where id = p_id for update;
  if not found then
    raise exception 'Avoir introuvable' using errcode = 'P0002';
  end if;
  if v_a.statut <> 'premier_avis' then
    raise exception 'Cet avoir est déjà validé' using errcode = 'BT002';
  end if;
  if v_a.avis1_par = v_moi then
    raise exception 'Le deuxième avis vient d''un autre membre du bureau' using errcode = 'BT004';
  end if;
  select statut into v_statut_facture from public.factures where id = v_a.facture for update;
  if v_statut_facture not in ('validee', 'envoyee', 'payee') then
    raise exception 'Cette facture est déjà annulée' using errcode = 'BT006';
  end if;
  v_numero := public.prochain_numero('A');
  update public.avoirs set statut = 'valide', avis2_par = v_moi, avis2_le = now(), numero = v_numero,
    emis_le = (now() at time zone 'Europe/Paris')::date
  where id = p_id;
  update public.factures set statut = 'annulee' where id = v_a.facture returning dossier, numero into v_dossier, v_facture;
  update public.dossiers set etape = 'facture', etape_le = now() where id = v_dossier and etape = 'paye';
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
  perform public.notifier(v_a.avis1_par, 'dossiers', public.prenom_acteur() || ' a validé ton avoir',
                          v_numero || ' annule ' || v_facture || ' : à envoyer au client', '/avoirs/' || p_id);
  return v_numero;
end $$;

-- 2. Supprimer un essai n'efface jamais une pièce numérotée, même validée à l'instant même.
create or replace function public.effacer_dossiers(p_dossiers uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  delete from public.factures where dossier = any (p_dossiers) and numero is null;
  delete from public.devis where dossier = any (p_dossiers) and numero is null;
  if exists (select 1 from public.devis where dossier = any (p_dossiers))
     or exists (select 1 from public.factures where dossier = any (p_dossiers)) then
    raise exception 'Une pièce numérotée se garde 10 ans : clos le dossier plutôt' using errcode = 'BT007';
  end if;
  delete from public.taches where dossier = any (p_dossiers);
  delete from public.evenements where dossier = any (p_dossiers);
  update public.notifications set lu_le = now() where lu_le is null and lien = any (select '/dossiers/' || d from unnest(p_dossiers) as d);
  delete from public.dossiers where id = any (p_dossiers);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 3. Le millième numéro de l'année garde ses quatre chiffres (D-2026-1000, jamais un doublon de D-2026-100).
create or replace function public.prochain_numero(p_serie text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_annee smallint := extract(year from (now() at time zone 'Europe/Paris'))::smallint;
  v_n integer;
begin
  insert into public.numeros (serie, annee, dernier) values (p_serie, v_annee, 1)
  on conflict (serie, annee) do update set dernier = public.numeros.dernier + 1
  returning dernier into v_n;
  return p_serie || '-' || v_annee || '-' || lpad(v_n::text, greatest(3, char_length(v_n::text)), '0');
end $$;

-- 4. Un formateur n'est jamais administrateur.
alter table public.membres add constraint membres_formateur_pas_admin check (not (est_admin and role = 'formateur'));

-- 5. Retirer l'accès : jamais plus aucun administrateur, même à deux au même instant ; et le téléphone
--    du membre retiré cesse de recevoir les notifications.
create or replace function public.changer_acces_membre(p_id uuid, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  if not p_actif and p_id = public.membre_courant_id() then
    raise exception 'Tu ne peux pas retirer ton propre accès' using errcode = '42501';
  end if;
  perform 1 from public.membres where est_admin and actif for update;
  if not p_actif and exists (select 1 from public.membres where id = p_id and est_admin)
     and (select count(*) from public.membres where est_admin and actif and id <> p_id) < 1 then
    raise exception 'Il faut garder au moins un administrateur' using errcode = '42501';
  end if;
  update public.membres set actif = p_actif where id = p_id;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;
  if not p_actif then
    delete from public.abonnements_push where membre = p_id;
  end if;
end $$;

create or replace function public.notifications_a_pousser()
returns table (notification uuid, titre text, texte text, lien text, nombre integer, regroupement text, endpoint text, p256dh text, auth text, calme boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.titre, n.texte, n.lien, n.nombre, n.regroupement, a.endpoint, a.p256dh, a.auth,
    coalesce(p.heures_calmes, true) and (
      extract(hour from now() at time zone 'Europe/Paris') >= 21
      or extract(hour from now() at time zone 'Europe/Paris') < 7
      or extract(isodow from now() at time zone 'Europe/Paris') = 7
    )
  from public.notifications n
  join public.membres m on m.id = n.membre and m.actif
  join public.abonnements_push a on a.membre = n.membre
  left join public.preferences_notifications p on p.membre = n.membre
  where n.pousse_le is null and n.lu_le is null and n.maj_le > now() - interval '6 hours'
    and coalesce((p.telephone ->> n.categorie::text)::boolean, true)
  limit 200
$$;

create or replace function public.generer_rappels() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_demain date := (now() at time zone 'Europe/Paris')::date + 1;
  v_nombre integer := 0;
  v_e record;
  v_t record;
  v_m record;
  v_cle text;
begin
  for v_e in select id, sorte, titre, heure_debut from public.evenements
             where jour = v_demain and sorte <> 'absence' and annule_le is null loop
    v_cle := 'rappel:' || v_e.id || ':' || v_demain;
    -- Une formation qui a son équipe : l'équipe seule. Sinon : le bureau, sauf ceux qui ont dit ne pas venir.
    for v_m in select q.membre as id from public.equipes q join public.membres m on m.id = q.membre and m.actif where q.evenement = v_e.id
               union
               select m.id from public.membres m where m.actif and m.role <> 'formateur'
                 and not (v_e.sorte = 'formation' and exists (select 1 from public.equipes q where q.evenement = v_e.id))
                 and not exists (select 1 from public.presences p where p.evenement = v_e.id and p.membre = m.id and not p.vient) loop
      if not exists (select 1 from public.notifications where membre = v_m.id and regroupement = v_cle) then
        insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
        values (v_m.id, 'agenda', 'Demain : ' || v_e.titre, coalesce('À ' || to_char(v_e.heure_debut, 'HH24"h"MI'), 'Toute la journée'),
                case when v_e.sorte = 'formation' then public.lien_session(v_m.id, v_e.id) else '/agenda/' || v_e.id end, v_cle);
        v_nombre := v_nombre + 1;
      end if;
    end loop;
  end loop;
  -- Les tâches de demain : à leur responsable, s'il a toujours accès.
  for v_t in select t.id, t.titre, t.responsable from public.taches t join public.membres m on m.id = t.responsable and m.actif
             where t.echeance = v_demain and t.etat <> 'fini' loop
    v_cle := 'rappel:' || v_t.id || ':' || v_demain;
    if not exists (select 1 from public.notifications where membre = v_t.responsable and regroupement = v_cle) then
      insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
      values (v_t.responsable, 'taches', 'À faire pour demain', v_t.titre, '/taches/' || v_t.id, v_cle);
      v_nombre := v_nombre + 1;
    end if;
  end loop;
  return v_nombre;
end $$;

-- 6. La dépense de l'assistant : notée pour le bureau seul (un formateur n'a pas l'assistant), et
--    1 $ au plus par question (le reste serait une erreur ou un abus).
create or replace function public.noter_assistant(p_entree integer, p_sortie integer, p_cache_lu integer, p_cache_ecrit integer, p_cout_micro_usd bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  perform public.exiger_bureau();
  insert into public.assistant_usages (membre, entree, sortie, cache_lu, cache_ecrit, cout_micro_usd)
  values (v_moi, greatest(p_entree, 0), greatest(p_sortie, 0), greatest(coalesce(p_cache_lu, 0), 0), greatest(coalesce(p_cache_ecrit, 0), 0),
          least(greatest(p_cout_micro_usd, 0), 1000000));
end $$;

-- 7. Les fichiers rangés gardent le rang de la pièce jointe dans son mail (deux « Scan.pdf » ne se
--    confondent plus), et ne s'accolent qu'à un mail que la personne peut voir.
alter table public.fichiers_dossier add column piece smallint check (piece between 0 and 29);
create index fichiers_dossier_piece_idx on public.fichiers_dossier (mail, piece);

drop function public.ranger_fichier_dossier(uuid, uuid, text, text, uuid);
create function public.ranger_fichier_dossier(p_id uuid, p_dossier uuid, p_chemin text, p_nom text, p_mail uuid, p_piece smallint default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_objet record;
  v_nom text := btrim(coalesce(p_nom, ''));
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.dossiers where id = p_dossier) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  if p_chemin is null or not starts_with(p_chemin, p_dossier::text || '/' || p_id::text || '/') then
    raise exception 'Chemin de fichier inattendu' using errcode = '22023';
  end if;
  if char_length(v_nom) not between 1 and 200 or v_nom ~ '[/\\[:cntrl:]]' then
    raise exception 'Nom de fichier inattendu' using errcode = '22023';
  end if;
  if p_mail is not null and not exists (
    select 1 from public.mails where id = p_mail and (boite is null or boite = public.membre_courant_id() or dossier is not null)
  ) then
    raise exception 'Mail introuvable' using errcode = 'P0002';
  end if;
  if (p_piece is not null) and (p_mail is null or p_piece not between 0 and 29) then
    raise exception 'Pièce jointe inattendue' using errcode = '22023';
  end if;
  select o.metadata, o.owner_id into v_objet from storage.objects o where o.bucket_id = 'dossiers' and o.name = p_chemin;
  if not found or v_objet.owner_id is distinct from auth.uid()::text then
    raise exception 'Fichier introuvable' using errcode = 'P0002';
  end if;
  insert into public.fichiers_dossier (id, dossier, chemin, nom_fichier, type_mime, taille, mail, piece, ajoute_par)
  values (p_id, p_dossier, p_chemin, v_nom, v_objet.metadata ->> 'mimetype',
          coalesce((v_objet.metadata ->> 'size')::bigint, 1), p_mail, p_piece, public.membre_courant_id());
  return p_id;
end $$;

revoke all on function public.exiger_auteur_devis(uuid), public.exiger_auteur_facture(uuid), public.exiger_suite_facture(uuid, public.statut_facture[]),
  public.exiger_envoi_facture(uuid), public.exiger_envoi_devis(uuid), public.exiger_envoi_avoir(uuid), public.creer_facture(uuid),
  public.valider_avoir(uuid), public.effacer_dossiers(uuid[]), public.prochain_numero(text), public.changer_acces_membre(uuid, boolean),
  public.notifications_a_pousser(), public.generer_rappels(),
  public.noter_assistant(integer, integer, integer, integer, bigint),
  public.ranger_fichier_dossier(uuid, uuid, text, text, uuid, smallint) from public, anon;
grant execute on function public.ranger_fichier_dossier(uuid, uuid, text, text, uuid, smallint) to authenticated;
