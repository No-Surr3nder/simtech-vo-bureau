-- Le répertoire : toutes les personnes à qui le bureau écrit, chez un client ou ailleurs (un
-- pompier d'un autre SDIS, une marque, un partenaire, une école, la presse…). Une personne est
-- soit rattachée à un client (catégorie « client »), soit rangée dans une autre catégorie avec le
-- nom de sa structure. Toujours le bureau seul (RLS déjà en place) ; le strict nécessaire : une
-- note courte, jamais de donnée sensible.

alter table public.contacts alter column client drop not null;
alter table public.contacts
  add column categorie text not null default 'client'
    check (categorie in ('client', 'pompier', 'partenaire', 'fabricant', 'fournisseur', 'institution', 'presse', 'autre')),
  add column organisme text check (organisme is null or char_length(organisme) between 1 and 120),
  add column note text check (note is null or char_length(note) between 1 and 500),
  add constraint contacts_client_ou_categorie check ((client is not null) = (categorie = 'client')),
  add constraint contacts_organisme_hors_client check (client is null or organisme is null);
comment on table public.contacts is 'Le répertoire du bureau : les personnes à qui on écrit, chez un client ou ailleurs. Le strict nécessaire.';
comment on column public.contacts.organisme is 'Hors client : la structure de la personne (marque, école, SDIS non client…).';
comment on column public.contacts.note is 'Une note courte pour le bureau (où on s''est connus, de quoi on parle). Jamais de donnée sensible.';
create index contacts_nom_idx on public.contacts (nom);

-- Ajouter ou corriger une personne. Les anciens appels (fiche client) ne passent ni catégorie, ni
-- structure, ni note : à la modification, un champ non passé (null) garde sa valeur ; une chaîne
-- vide l'efface.
drop function public.enregistrer_contact(uuid, uuid, text, text, text, text, text, text);
create function public.enregistrer_contact(
  p_id uuid, p_client uuid, p_prenom text, p_nom text, p_fonction text, p_email text, p_telephone text,
  p_grade text default null, p_categorie text default null, p_organisme text default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_categorie text := coalesce(nullif(btrim(p_categorie), ''), case when p_client is null then 'autre' else 'client' end);
  v_client uuid := case when v_categorie = 'client' then p_client end;
begin
  perform public.exiger_bureau();
  if v_categorie = 'client' and v_client is null then
    raise exception 'Choisis le client de cette personne' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.contacts (client, categorie, organisme, prenom, nom, grade, fonction, email, telephone, note)
    values (v_client, v_categorie,
            case when v_categorie = 'client' then null else nullif(btrim(coalesce(p_organisme, '')), '') end,
            nullif(btrim(p_prenom), ''), btrim(p_nom), nullif(btrim(coalesce(p_grade, '')), ''), nullif(btrim(p_fonction), ''),
            nullif(lower(btrim(p_email)), ''), nullif(btrim(p_telephone), ''), nullif(btrim(coalesce(p_note, '')), ''))
    returning id into v_id;
  else
    update public.contacts set
      client = v_client, categorie = v_categorie,
      organisme = case when v_categorie = 'client' then null when p_organisme is null then organisme else nullif(btrim(p_organisme), '') end,
      note = case when p_note is null then note else nullif(btrim(p_note), '') end,
      prenom = nullif(btrim(p_prenom), ''), nom = btrim(p_nom), grade = nullif(btrim(coalesce(p_grade, '')), ''),
      fonction = nullif(btrim(p_fonction), ''), email = nullif(lower(btrim(p_email)), ''), telephone = nullif(btrim(p_telephone), '')
    where id = v_id;
    if not found then
      raise exception 'Contact introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;
revoke all on function public.enregistrer_contact(uuid, uuid, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.enregistrer_contact(uuid, uuid, text, text, text, text, text, text, text, text, text) to authenticated;

-- La recherche trouve aussi les personnes du répertoire (le bureau seul : RLS des contacts).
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
  (select 'facture', f.id, coalesce(f.numero, 'Facture en brouillon') || ' · ' || c.nom, f.objet, '/factures/' || f.id, f.maj_le
   from public.factures f join public.dossiers d on d.id = f.dossier join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(coalesce(f.numero, '') || ' ' || f.objet || ' ' || c.nom) like all (mots.motifs)
   order by f.maj_le desc limit 4)
  union all
  (select 'avoir', a.id, coalesce(a.numero, 'Avoir en attente') || ' · ' || c.nom, a.motif, '/avoirs/' || a.id, a.maj_le
   from public.avoirs a join public.factures f on f.id = a.facture join public.dossiers d on d.id = f.dossier join public.clients c on c.id = d.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(coalesce(a.numero, '') || ' ' || coalesce(f.numero, '') || ' ' || a.motif || ' ' || c.nom) like all (mots.motifs)
   order by a.maj_le desc limit 4)
  union all
  (select 'mail', ml.id, coalesce(ml.de_nom, ml.de_adresse) || ' · ' || coalesce(nullif(ml.objet, ''), '(sans objet)'), left(ml.texte, 200), '/courrier/' || ml.id, ml.recu_le
   from public.mails ml, mots
   where cardinality(mots.motifs) > 0 and not ml.publicite
     and public.sans_accent(coalesce(ml.de_nom, '') || ' ' || ml.de_adresse || ' ' || ml.objet || ' ' || left(ml.texte, 4000)) like all (mots.motifs)
   order by ml.recu_le desc limit 5)
  union all
  (select 'client', c.id, c.nom, nullif(concat_ws(' · ', c.service, c.ville), ''), '/clients/' || c.id, c.maj_le
   from public.clients c, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(c.nom || ' ' || coalesce(c.service, '') || ' ' || coalesce(c.ville, '')) like all (mots.motifs)
   order by c.nom limit 4)
  union all
  (select 'contact', ct.id, concat_ws(' ', ct.grade, ct.prenom, ct.nom),
          nullif(concat_ws(' · ', ct.fonction, coalesce(c.nom, ct.organisme)), ''), '/repertoire/' || ct.id, ct.maj_le
   from public.contacts ct left join public.clients c on c.id = ct.client, mots
   where cardinality(mots.motifs) > 0
     and public.sans_accent(concat_ws(' ', ct.grade, ct.prenom, ct.nom, ct.fonction, ct.organisme, c.nom, ct.email)) like all (mots.motifs)
   order by ct.nom limit 5)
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
