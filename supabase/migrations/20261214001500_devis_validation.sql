-- Étape 3 : valider un devis (deux avis), le numéroter sans trou, archiver son PDF, l'envoyer,
-- puis noter la réponse du client. Règle de l'asso : le responsable du dossier donne le premier
-- avis, un autre membre du bureau le second ; la pièce validée ne se modifie plus.

alter table public.devis
  add column envoye_le timestamptz,
  add column envoye_a text check (envoye_a is null or char_length(envoye_a) <= 300),
  add column decide_le timestamptz;

-- Les numéros des pièces, continus et sans trou, par série (D devis, F factures, A avoirs) et
-- par année. Avancés seulement dans la transaction qui valide la pièce : si elle échoue, le
-- numéro n'est pas consommé. Aucun accès direct (pas de politique) : c'est de la plomberie,
-- le numéro lui-même est noté au journal avec la pièce.
create table public.numeros (
  serie text not null check (serie in ('D', 'F', 'A')),
  annee smallint not null check (annee between 2026 and 2100),
  dernier integer not null check (dernier >= 1),
  primary key (serie, annee)
);
comment on table public.numeros is 'Compteurs des numéros de pièces (D, F, A) par année. Avancés dans la transaction de validation : jamais de trou.';
alter table public.numeros enable row level security;
revoke all on public.numeros from anon, authenticated;

create function public.prochain_numero(p_serie text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_annee smallint := extract(year from (now() at time zone 'Europe/Paris'))::smallint;
  v_n integer;
begin
  insert into public.numeros (serie, annee, dernier) values (p_serie, v_annee, 1)
  on conflict (serie, annee) do update set dernier = public.numeros.dernier + 1
  returning dernier into v_n;
  return p_serie || '-' || v_annee || '-' || lpad(v_n::text, 3, '0');
end $$;
revoke all on function public.prochain_numero(text) from public, anon, authenticated;

-- Ce qui sortirait en « [à compléter] » : tant qu'il en reste, pas d'avis possible.
create function public.manques_devis(p_id uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d record;
  v_c record;
  v_i jsonb;
  v_decharge jsonb;
  v_m text[] := '{}';
  vide constant text := '';
begin
  select * into v_d from public.devis where id = p_id;
  select c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_c
  from public.dossiers d join public.clients c on c.id = d.client where d.id = v_d.dossier;
  select valeur into v_i from public.reglages where cle = 'identite';
  select valeur into v_decharge from public.reglages where cle = 'decharge';
  if not exists (select 1 from public.devis_lignes where devis = p_id) then
    v_m := v_m || 'au moins une prestation'::text;
  elsif v_d.total is null or exists (select 1 from public.devis_lignes where devis = p_id and prix is null) then
    v_m := v_m || 'un prix sur chaque ligne'::text;
  end if;
  if coalesce(btrim(v_i ->> 'siret'), vide) = vide then v_m := v_m || 'le SIRET de l''asso'::text; end if;
  if coalesce(btrim(v_i #>> '{tva,mention}'), vide) = vide then v_m := v_m || 'la mention TVA'::text; end if;
  if v_d.annexe_decharge then
    if coalesce(btrim(v_i #>> '{assurance,assureur}'), vide) = vide or coalesce(btrim(v_i #>> '{assurance,police}'), vide) = vide then
      v_m := v_m || 'l''attestation d''assurance'::text;
    end if;
    if coalesce(v_decharge ->> 'statut', vide) <> 'validé' then v_m := v_m || 'la décharge validée'::text; end if;
  end if;
  if v_c.adresse is null or v_c.code_postal is null or v_c.ville is null then v_m := v_m || 'l''adresse du client'::text; end if;
  if v_c.personne_publique and v_c.siret is null then v_m := v_m || 'le SIRET du client'::text; end if;
  return v_m;
end $$;
revoke all on function public.manques_devis(uuid) from public, anon, authenticated;

-- Donner son avis. Premier avis : le responsable du dossier, sur un devis complet. Second avis :
-- un autre membre du bureau ; le devis est alors validé, numéroté, et son client figé. Rend le
-- numéro attribué (ou null après un premier avis).
create function public.donner_avis_devis(p_id uuid) returns text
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
  select d.responsable, d.clos_le, c.nom, c.service, c.adresse, c.code_postal, c.ville, c.siret, c.personne_publique into v_dos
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
    if v_dos.responsable is distinct from v_moi then
      raise exception 'Le premier avis est celui du responsable du dossier' using errcode = '42501';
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
  return v_numero;
end $$;

-- Retirer son premier avis (« Annuler ») tant que le second n'est pas donné.
create function public.retirer_avis_devis(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.devis set statut = 'brouillon', avis1_par = null, avis1_le = null
  where id = p_id and statut = 'premier_avis' and avis1_par = public.membre_courant_id();
  if not found then
    raise exception 'Il n''y a pas d''avis à retirer' using errcode = '22023';
  end if;
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
end $$;

-- Le PDF validé est rangé une fois pour toutes : son chemin et son empreinte (SHA-256).
create function public.archiver_pdf_devis(p_id uuid, p_chemin text, p_empreinte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
begin
  perform public.exiger_bureau();
  select numero, statut, pdf_chemin, pdf_empreinte into v_d from public.devis where id = p_id for update;
  if not found or v_d.numero is null then
    raise exception 'Seul un devis validé s''archive' using errcode = '22023';
  end if;
  if p_chemin is distinct from 'devis/' || v_d.numero || '.pdf' or p_empreinte !~ '^[0-9a-f]{64}$' then
    raise exception 'Chemin ou empreinte inattendus' using errcode = '22023';
  end if;
  if v_d.pdf_chemin is not null then
    if v_d.pdf_chemin = p_chemin and v_d.pdf_empreinte = p_empreinte then
      return;
    end if;
    raise exception 'Le PDF de ce devis est déjà archivé' using errcode = 'BT005';
  end if;
  update public.devis set pdf_chemin = p_chemin, pdf_empreinte = p_empreinte where id = p_id;
end $$;

-- Envoyer : le responsable du dossier (ou un administrateur), sur un devis validé.
create function public.exiger_envoi_devis(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d record;
begin
  select dossier, statut into v_d from public.devis where id = p_id;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_d.dossier);
  if v_d.statut not in ('valide', 'envoye') then
    raise exception 'Seul un devis validé s''envoie' using errcode = 'BT006';
  end if;
end $$;

create function public.marquer_devis_envoye(p_id uuid, p_a text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_envoi_devis(p_id);
  update public.devis set statut = 'envoye', envoye_le = now(), envoye_a = nullif(left(btrim(coalesce(p_a, '')), 300), '')
  where id = p_id;
end $$;

-- La réponse du client : accepté (le dossier passe à la formation), refusé, ou devis annulé.
-- Le numéro reste : une pièce annulée garde sa place dans la suite.
create function public.decider_devis(p_id uuid, p_issue public.statut_devis) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d record;
  v_nom text;
  v_m record;
begin
  select v.dossier, v.statut, v.numero, v.objet into v_d from public.devis v where v.id = p_id for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_d.dossier);
  if p_issue not in ('accepte', 'refuse', 'annule') or v_d.statut not in ('valide', 'envoye') then
    raise exception 'Cette réponse ne vaut que pour un devis validé ou envoyé' using errcode = 'BT006';
  end if;
  update public.devis set statut = p_issue, decide_le = now() where id = p_id;
  if p_issue = 'accepte' then
    update public.dossiers set etape = 'formation', etape_le = now() where id = v_d.dossier and etape in ('demande', 'devis');
    select c.nom into v_nom from public.dossiers d join public.clients c on c.id = d.client where d.id = v_d.dossier;
    for v_m in select id from public.membres where actif and role <> 'formateur' loop
      perform public.notifier(v_m.id, 'dossiers', v_nom || ' a accepté le devis', v_d.numero || ' · ' || v_d.objet, '/devis/' || p_id);
    end loop;
  end if;
end $$;

revoke all on function
  public.donner_avis_devis(uuid), public.retirer_avis_devis(uuid), public.archiver_pdf_devis(uuid, text, text),
  public.exiger_envoi_devis(uuid), public.marquer_devis_envoye(uuid, text), public.decider_devis(uuid, public.statut_devis)
from public, anon;
grant execute on function
  public.donner_avis_devis(uuid), public.retirer_avis_devis(uuid), public.archiver_pdf_devis(uuid, text, text),
  public.exiger_envoi_devis(uuid), public.marquer_devis_envoye(uuid, text), public.decider_devis(uuid, public.statut_devis)
to authenticated;

-- Les PDF validés : un tiroir privé, à Paris. Le bureau y range un devis validé, une seule fois
-- (pas de remplacement ni d'effacement : aucune politique ne le permet), et le relit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pieces', 'pieces', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

create policy "Le bureau lit les pièces" on storage.objects for select to authenticated
  using (bucket_id = 'pieces' and (select public.est_du_bureau()));
create policy "Le bureau range le PDF d'un devis validé" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'pieces' and (select public.est_du_bureau())
    and exists (select 1 from public.devis d where d.numero is not null and d.pdf_chemin is null and name = 'devis/' || d.numero || '.pdf')
  );

-- La recherche trouve aussi les devis, par numéro, client ou objet.
create or replace function public.rechercher(p_q text) returns table (
  sorte text, id uuid, titre text, extrait text, lien text, le timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with mots as (
    select coalesce(array_agg('%' || m || '%'), '{}') as motifs
    from (
      select regexp_replace(m, '[%_\\]', '', 'g') as m
      from regexp_split_to_table(public.sans_accent(left(btrim(p_q), 80)), '\s+') as m
      limit 6
    ) as t
    where char_length(m) >= 2
  )
  (select 'dossier', d.id, coalesce(c.nom || ' · ', '') || d.titre, d.note, '/dossiers/' || d.id, d.maj_le
   from public.dossiers d left join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(d.titre || ' ' || coalesce(c.nom, '') || ' ' || coalesce(c.service, '') || ' ' || coalesce(d.note, '')) like all (mots.motifs)
   order by (d.clos_le is not null), d.maj_le desc limit 6)
  union all
  (select 'devis', v.id, coalesce(v.numero, 'Devis en brouillon') || ' · ' || c.nom, v.objet, '/devis/' || v.id, v.maj_le
   from public.devis v join public.dossiers d on d.id = v.dossier join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(coalesce(v.numero, '') || ' ' || v.objet || ' ' || c.nom) like all (mots.motifs)
   order by v.maj_le desc limit 4)
  union all
  (select 'client', c.id, c.nom, nullif(concat_ws(' · ', c.service, c.ville), ''), '/clients/' || c.id, c.maj_le
   from public.clients c, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(c.nom || ' ' || coalesce(c.service, '') || ' ' || coalesce(c.ville, '')) like all (mots.motifs)
   order by c.nom limit 4)
  union all
  (select 'tache', t.id, t.titre, t.note, '/taches/' || t.id, coalesce(t.echeance::timestamptz, t.maj_le)
   from public.taches t, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(t.titre || ' ' || coalesce(t.note, '')) like all (mots.motifs)
   order by (t.etat = 'fini'), t.maj_le desc limit 6)
  union all
  (select 'evenement', e.id, e.titre, e.lieu, '/agenda/' || e.id, e.jour::timestamptz
   from public.evenements e, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(e.titre || ' ' || coalesce(e.lieu, '') || ' ' || coalesce(e.note, '')) like all (mots.motifs)
   order by (e.annule_le is not null), abs(e.jour - current_date) limit 6)
  union all
  (select 'message', m.id, f.titre, m.texte, '/messages/' || f.id, m.cree_le
   from public.messages m join public.fils f on f.id = m.fil, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(m.texte) like all (mots.motifs)
   order by m.cree_le desc limit 6)
  union all
  (select 'discussion', f.id, f.titre, null, '/messages/' || f.id, f.dernier_message_le
   from public.fils f, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(f.titre) like all (mots.motifs)
   order by f.dernier_message_le desc limit 4)
  union all
  (select 'membre', mb.id, mb.prenom || ' ' || mb.nom, null, '/membres', mb.maj_le
   from public.membres mb, mots
   where cardinality(mots.motifs) > 0 and mb.actif and public.sans_accent(mb.prenom || ' ' || mb.nom) like all (mots.motifs)
   order by mb.prenom limit 4)
$$;
