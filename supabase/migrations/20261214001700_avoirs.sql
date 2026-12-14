-- Étape 3 : les avoirs. Une facture validée ne se modifie jamais : une erreur se corrige par un
-- avoir, qui l'annule en entier (avec son motif). Deux avis, comme toute pièce : celui qui le
-- prépare donne le premier, un autre membre du bureau le second ; l'avoir prend alors son numéro
-- A-AAAA-NNN (sans trou), la facture passe « annulée », et une nouvelle facture peut être faite.

create type public.statut_avoir as enum ('premier_avis', 'valide', 'envoye');

create table public.avoirs (
  id uuid primary key default gen_random_uuid(),
  facture uuid not null unique references public.factures (id) on delete restrict,
  numero text unique check (numero is null or numero ~ '^A-[0-9]{4}-[0-9]{3,}$'),
  statut public.statut_avoir not null default 'premier_avis',
  motif text not null check (char_length(btrim(motif)) between 3 and 500),
  total numeric(12, 2) not null check (total >= 0),
  emis_le date,
  client jsonb,
  avis1_par uuid not null references public.membres (id),
  avis1_le timestamptz not null default now(),
  avis2_par uuid references public.membres (id),
  avis2_le timestamptz,
  pdf_chemin text,
  pdf_empreinte text check (pdf_empreinte is null or pdf_empreinte ~ '^[0-9a-f]{64}$'),
  envoye_le timestamptz,
  envoye_par text check (envoye_par is null or envoye_par in ('mail', 'chorus', 'autre')),
  envoye_a text check (envoye_a is null or char_length(envoye_a) <= 300),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.avoirs is 'Avoirs : chacun annule une facture validée, en entier, avec son motif. Deux avis, numéro A-AAAA-NNN sans trou.';

alter table public.avoirs enable row level security;
revoke all on public.avoirs from anon, authenticated;
grant select on public.avoirs to authenticated;
create policy "Le bureau voit les avoirs" on public.avoirs for select to authenticated using ((select public.est_du_bureau()));
create trigger avoirs_maj_le before update on public.avoirs for each row execute function public.toucher_maj_le();
create trigger avoirs_journal after insert or update or delete on public.avoirs for each row execute function public.journaliser();

-- Préparer l'avoir d'une facture validée (envoyée ou payée) : c'est le premier avis.
create function public.creer_avoir(p_facture uuid, p_motif text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_f record;
  v_id uuid;
  v_m record;
begin
  perform public.exiger_suite_facture(p_facture, array['validee', 'envoyee', 'payee']::public.statut_facture[]);
  if char_length(btrim(coalesce(p_motif, ''))) < 3 then
    raise exception 'Dis pourquoi la facture est annulée' using errcode = '22023';
  end if;
  if exists (select 1 from public.avoirs where facture = p_facture) then
    raise exception 'Cette facture a déjà son avoir' using errcode = 'BT001';
  end if;
  select f.numero, f.total, f.client into v_f from public.factures f where f.id = p_facture;
  insert into public.avoirs (facture, motif, total, client, avis1_par)
  values (p_facture, btrim(p_motif), coalesce(v_f.total, 0), v_f.client, v_moi)
  returning id into v_id;
  for v_m in select id from public.membres where actif and role <> 'formateur' and id <> v_moi loop
    perform public.notifier(v_m.id, 'dossiers', public.prenom_acteur() || ' demande ton avis sur un avoir',
                            'Annule ' || v_f.numero || ' · ' || btrim(p_motif), '/avoirs/' || v_id, 'avis:' || v_id);
  end loop;
  return v_id;
end $$;

-- « Annuler » : retirer son avoir tant que le second avis n'est pas donné.
create function public.retirer_avoir(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_facture uuid;
begin
  perform public.exiger_bureau();
  delete from public.avoirs where id = p_id and statut = 'premier_avis' and avis1_par = public.membre_courant_id()
  returning facture into v_facture;
  if v_facture is null then
    raise exception 'Il n''y a pas d''avoir à retirer' using errcode = '22023';
  end if;
  update public.notifications set lu_le = now() where regroupement = 'avis:' || p_id and lu_le is null;
  return v_facture;
end $$;

-- Second avis : l'avoir est numéroté, la facture annulée, le dossier revient à l'étape Facture.
create function public.valider_avoir(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_a record;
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

create function public.archiver_pdf_avoir(p_id uuid, p_chemin text, p_empreinte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a record;
begin
  perform public.exiger_bureau();
  select numero, pdf_chemin, pdf_empreinte into v_a from public.avoirs where id = p_id for update;
  if not found or v_a.numero is null then
    raise exception 'Seul un avoir validé s''archive' using errcode = '22023';
  end if;
  if p_chemin is distinct from 'avoirs/' || v_a.numero || '.pdf' or p_empreinte !~ '^[0-9a-f]{64}$' then
    raise exception 'Chemin ou empreinte inattendus' using errcode = '22023';
  end if;
  if v_a.pdf_chemin is not null then
    if v_a.pdf_chemin = p_chemin and v_a.pdf_empreinte = p_empreinte then
      return;
    end if;
    raise exception 'Le PDF de cet avoir est déjà archivé' using errcode = 'BT005';
  end if;
  update public.avoirs set pdf_chemin = p_chemin, pdf_empreinte = p_empreinte where id = p_id;
end $$;

-- Envoyer l'avoir : le responsable du dossier (ou un administrateur), une fois validé.
create function public.exiger_envoi_avoir(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_a record;
begin
  select a.statut, f.dossier into v_a from public.avoirs a join public.factures f on f.id = a.facture where a.id = p_id;
  if not found then
    raise exception 'Avoir introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_responsable_dossier(v_a.dossier);
  if v_a.statut not in ('valide', 'envoye') then
    raise exception 'Seul un avoir validé s''envoie' using errcode = 'BT006';
  end if;
end $$;

create function public.marquer_avoir_envoye(p_id uuid, p_par text, p_a text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_envoi_avoir(p_id);
  if p_par not in ('mail', 'chorus', 'autre') then
    raise exception 'Envoi inconnu' using errcode = '22023';
  end if;
  update public.avoirs set statut = 'envoye', envoye_le = now(), envoye_par = p_par, envoye_a = nullif(left(btrim(coalesce(p_a, '')), 300), '')
  where id = p_id;
end $$;

revoke all on function
  public.creer_avoir(uuid, text), public.retirer_avoir(uuid), public.valider_avoir(uuid), public.archiver_pdf_avoir(uuid, text, text),
  public.exiger_envoi_avoir(uuid), public.marquer_avoir_envoye(uuid, text, text)
from public, anon;
grant execute on function
  public.creer_avoir(uuid, text), public.retirer_avoir(uuid), public.valider_avoir(uuid), public.archiver_pdf_avoir(uuid, text, text),
  public.exiger_envoi_avoir(uuid), public.marquer_avoir_envoye(uuid, text, text)
to authenticated;

-- Le tiroir des pièces accepte aussi le PDF d'un avoir validé, à son nom, une fois.
drop policy "Le bureau range le PDF d'une pièce validée" on storage.objects;
create policy "Le bureau range le PDF d'une pièce validée" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'pieces' and (select public.est_du_bureau())
    and (
      exists (select 1 from public.devis d where d.numero is not null and d.pdf_chemin is null and name = 'devis/' || d.numero || '.pdf')
      or exists (select 1 from public.factures f where f.numero is not null and f.pdf_chemin is null and name = 'factures/' || f.numero || '.pdf')
      or exists (select 1 from public.avoirs a where a.numero is not null and a.pdf_chemin is null and name = 'avoirs/' || a.numero || '.pdf')
    )
  );

-- La recherche trouve aussi les avoirs, par numéro, client ou motif.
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
