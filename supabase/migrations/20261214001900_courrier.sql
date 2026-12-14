-- Étape 3 : le courrier de contact@. Toutes les 5 minutes, la base demande au serveur de l'appli
-- de relever la boîte (IMAP, lecture seule : rien n'est supprimé ni marqué lu). Chaque mail est
-- rangé tout seul quand c'est possible (le fil d'une conversation, une référence D-/F-/A-, l'adresse
-- d'un contact), puis le bureau dit qui s'en occupe. Les mails des 12 derniers mois sont repris au
-- démarrage ; ceux de plus de 7 jours arrivent déjà « réglés », pour ne pas noyer la liste.

create type public.etat_mail as enum ('a_traiter', 'en_cours', 'traite', 'ignore');

create table public.mails (
  id uuid primary key default gen_random_uuid(),
  message_id text not null unique check (char_length(message_id) between 1 and 998),
  -- Le fil : l'identifiant du premier mail de la conversation (References, sinon In-Reply-To, sinon lui-même).
  fil text not null check (char_length(fil) between 1 and 998),
  sortant boolean not null default false,
  de_nom text check (de_nom is null or char_length(de_nom) <= 200),
  de_adresse text not null check (char_length(de_adresse) between 3 and 320),
  a text[] not null default '{}' check (cardinality(a) <= 50),
  objet text not null default '' check (char_length(objet) <= 500),
  recu_le timestamptz not null,
  texte text not null default '' check (char_length(texte) <= 20000),
  pieces jsonb not null default '[]' check (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) <= 30),
  publicite boolean not null default false,
  reference text check (reference is null or reference ~ '^[DFA]-[0-9]{4}-[0-9]{3,}$'),
  dossier uuid references public.dossiers (id) on delete set null,
  client uuid references public.clients (id) on delete set null,
  etat public.etat_mail not null default 'a_traiter',
  pris_par uuid references public.membres (id),
  pris_le timestamptz,
  traite_par uuid references public.membres (id),
  traite_le timestamptz,
  tache uuid references public.taches (id) on delete set null,
  uid_imap bigint,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint mails_pris check ((etat = 'en_cours') = (pris_par is not null))
);
comment on table public.mails is 'Les mails de contact@ (relevés, jamais supprimés de la boîte). Le texte seul : jamais le HTML.';
create index mails_etat_idx on public.mails (etat, recu_le desc);
create index mails_dossier_idx on public.mails (dossier, recu_le) where dossier is not null;
create index mails_fil_idx on public.mails (fil);

alter table public.mails enable row level security;
revoke all on public.mails from anon, authenticated;
grant select on public.mails to authenticated;
create policy "Le bureau voit les mails" on public.mails for select to authenticated using ((select public.est_du_bureau()));
create trigger mails_maj_le before update on public.mails for each row execute function public.toucher_maj_le();

-- Journal : les gestes sur un mail (qui le prend, le range, le règle), sans recopier son texte ni
-- ses pièces jointes (le mail lui-même, horodaté et jamais modifié, est la trace de ce qu'il dit).
create function public.journaliser_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.journal (auteur, action, objet, objet_id, avant, apres)
  values (
    public.membre_courant_id(), lower(tg_op), tg_table_name,
    case when tg_op = 'DELETE' then old.id::text else new.id::text end,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'texte' - 'pieces' end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'texte' - 'pieces' end
  );
  return coalesce(new, old);
end $$;
revoke all on function public.journaliser_mail() from public, anon, authenticated;
create trigger mails_journal after insert or update or delete on public.mails for each row execute function public.journaliser_mail();

-- Où en est le relevé : le serveur seul l'écrit ; le bureau voit l'heure du dernier relevé.
create table public.releve_courrier (
  boite text primary key,
  uid_validite bigint not null,
  dernier_uid bigint not null default 0,
  releve_le timestamptz,
  erreur text check (erreur is null or char_length(erreur) <= 300),
  maj_le timestamptz not null default now()
);
alter table public.releve_courrier enable row level security;
revoke all on public.releve_courrier from anon, authenticated;

-- Le jeton du relevé : fabriqué ici, rangé chiffré dans le coffre de la base (Vault). Personne ne le voit.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'jeton_courrier', 'Jeton du relevé du courrier (pg_cron → /cron/courrier)')
where not exists (select 1 from vault.secrets where name = 'jeton_courrier');

-- Le serveur vérifie le jeton reçu : on compare des empreintes, jamais le jeton lui-même.
create function public.jeton_courrier_valide(p_jeton text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(char_length(p_jeton) = 64 and extensions.digest(p_jeton, 'sha256') = extensions.digest(s.decrypted_secret, 'sha256'), false)
  from vault.decrypted_secrets s where s.name = 'jeton_courrier'
$$;

create function public.etat_releve(p_boite text) returns table (uid_validite bigint, dernier_uid bigint)
language sql stable security definer set search_path = '' as $$
  select uid_validite, dernier_uid from public.releve_courrier where boite = p_boite
$$;

create function public.noter_releve(p_boite text, p_uid_validite bigint, p_dernier_uid bigint, p_erreur text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.releve_courrier (boite, uid_validite, dernier_uid, releve_le, erreur)
  values (p_boite, coalesce(p_uid_validite, 0), coalesce(p_dernier_uid, 0), case when p_erreur is null then now() end, left(p_erreur, 300))
  on conflict (boite) do update set
    uid_validite = coalesce(p_uid_validite, releve_courrier.uid_validite),
    dernier_uid = coalesce(p_dernier_uid, releve_courrier.dernier_uid),
    releve_le = case when p_erreur is null then now() else releve_courrier.releve_le end,
    erreur = left(p_erreur, 300), maj_le = now();
end $$;

-- Pour l'écran : « Relevé il y a 3 min », ou ce qui ne va pas.
create function public.dernier_releve() returns table (releve_le timestamptz, erreur text, maj_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.releve_le, r.erreur, r.maj_le from public.releve_courrier r where r.boite = 'INBOX' and public.est_du_bureau()
$$;

-- Ranger les mails relevés (le serveur seul). Chaque mail une fois (message_id). Rangement :
-- 1) le fil d'une conversation déjà rangée ; 2) une référence de pièce (D-, F-, A-) ;
-- 3) l'adresse d'un contact : le client, et son dossier s'il n'en a qu'un d'ouvert.
create function public.ranger_mails(p_mails jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  v_id uuid;
  v_fil text;
  v_sortant boolean;
  v_recu timestamptz;
  v_reference text;
  v_publicite boolean;
  v_adresse text;
  v_dossier uuid;
  v_client uuid;
  v_etat public.etat_mail;
  v_resp uuid;
  v_qui text;
  v_m record;
  v_ajoutes int := 0;
  v_ranges int := 0;
begin
  if jsonb_typeof(p_mails) <> 'array' or jsonb_array_length(p_mails) > 100 then
    raise exception 'Lot de mails inattendu' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(p_mails) loop
    continue when exists (select 1 from public.mails where message_id = e ->> 'message_id');
    v_fil := coalesce(nullif(e ->> 'fil', ''), e ->> 'message_id');
    v_sortant := coalesce((e ->> 'sortant')::boolean, false);
    v_recu := (e ->> 'recu_le')::timestamptz;
    v_reference := nullif(e ->> 'reference', '');
    v_publicite := coalesce((e ->> 'publicite')::boolean, false) and not v_sortant;
    -- L'autre partie : l'expéditeur d'un mail reçu, le premier destinataire d'un mail envoyé.
    v_adresse := lower(case when v_sortant then e -> 'a' ->> 0 else e ->> 'de_adresse' end);
    v_dossier := null;
    v_client := null;

    select m.dossier, m.client into v_dossier, v_client from public.mails m
    where m.fil = v_fil and (m.dossier is not null or m.client is not null) order by m.recu_le desc limit 1;
    if v_dossier is null and v_reference is not null then
      select coalesce(
        (select dossier from public.devis where numero = v_reference),
        (select dossier from public.factures where numero = v_reference),
        (select f.dossier from public.avoirs a join public.factures f on f.id = a.facture where a.numero = v_reference)
      ) into v_dossier;
    end if;
    if v_dossier is null and v_client is null and v_adresse is not null and not v_publicite then
      select min(c.client::text)::uuid into v_client from public.contacts c where c.email = v_adresse
      having count(distinct c.client) = 1;
      if v_client is not null then
        select min(d.id::text)::uuid into v_dossier from public.dossiers d where d.client = v_client and d.clos_le is null
        having count(*) = 1;
      end if;
    end if;
    if v_dossier is not null then
      select d.client into v_client from public.dossiers d where d.id = v_dossier;
    end if;

    v_etat := case
      when v_sortant then 'traite'
      when v_publicite then 'ignore'
      when v_recu < now() - interval '7 days' then 'traite'
      else 'a_traiter' end;

    insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, pieces, publicite, reference,
                              dossier, client, etat, traite_le, uid_imap)
    values (e ->> 'message_id', v_fil, v_sortant, nullif(left(e ->> 'de_nom', 200), ''), left(lower(e ->> 'de_adresse'), 320),
            coalesce(array(select lower(left(x, 320)) from jsonb_array_elements_text(e -> 'a') as x limit 50), '{}'),
            left(coalesce(e ->> 'objet', ''), 500), v_recu, left(coalesce(e ->> 'texte', ''), 20000), coalesce(e -> 'pieces', '[]'),
            v_publicite, v_reference, v_dossier, v_client, v_etat, case when v_etat = 'traite' then now() end, (e ->> 'uid')::bigint)
    returning id into v_id;
    v_ajoutes := v_ajoutes + 1;
    if v_dossier is not null or v_client is not null then
      v_ranges := v_ranges + 1;
    end if;

    if v_sortant then
      -- Une réponse est partie (depuis l'appli ou la boîte) : les mails reçus avant, dans ce fil, sont réglés.
      update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_le = now()
      where fil = v_fil and not sortant and etat in ('a_traiter', 'en_cours') and recu_le <= v_recu;
    elsif v_etat = 'a_traiter' and v_recu > now() - interval '1 day' then
      -- Prévenir : le responsable du dossier, sinon tout le bureau (regroupé).
      select d.responsable into v_resp from public.dossiers d where d.id = v_dossier;
      v_qui := coalesce((select c.nom from public.clients c where c.id = v_client), nullif(e ->> 'de_nom', ''), e ->> 'de_adresse');
      if v_resp is not null then
        perform public.notifier(v_resp, 'courrier', left(v_qui, 80) || ' a écrit', left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'mail:' || v_fil);
      else
        for v_m in select id from public.membres where actif and role <> 'formateur' loop
          perform public.notifier(v_m.id, 'courrier', 'Nouveau mail de ' || left(v_qui, 80), left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'courrier');
        end loop;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ajoutes', v_ajoutes, 'ranges', v_ranges);
end $$;

revoke all on function public.jeton_courrier_valide(text), public.etat_releve(text), public.noter_releve(text, bigint, bigint, text),
  public.ranger_mails(jsonb) from public, anon, authenticated;
grant execute on function public.jeton_courrier_valide(text), public.etat_releve(text), public.noter_releve(text, bigint, bigint, text),
  public.ranger_mails(jsonb) to service_role;
revoke all on function public.dernier_releve() from public, anon;
grant execute on function public.dernier_releve() to authenticated;

-- Les gestes du bureau sur un mail (et sur tout son fil).
create function public.exiger_mail(p_id uuid) returns public.mails
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.mails;
begin
  perform public.exiger_bureau();
  select * into v from public.mails where id = p_id;
  if not found then
    raise exception 'Mail introuvable' using errcode = 'P0002';
  end if;
  return v;
end $$;
revoke all on function public.exiger_mail(uuid) from public, anon, authenticated;

-- « Je m'en occupe » : le fil (les mails reçus pas encore réglés) est à moi.
create function public.prendre_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_autre text;
begin
  select mb.prenom into v_autre from public.mails m join public.membres mb on mb.id = m.pris_par
  where m.fil = v.fil and m.etat = 'en_cours' and m.pris_par <> v_moi limit 1;
  if v_autre is not null then
    raise exception '% s''en occupe déjà', v_autre using errcode = 'BT001';
  end if;
  update public.mails set etat = 'en_cours', pris_par = v_moi, pris_le = now(), traite_par = null, traite_le = null
  where fil = v.fil and not sortant and etat in ('a_traiter', 'en_cours');
  if not found then
    update public.mails set etat = 'en_cours', pris_par = v_moi, pris_le = now(), traite_par = null, traite_le = null where id = p_id;
  end if;
end $$;

-- « Annuler » : je ne m'en occupe plus (ou un administrateur le libère).
create function public.lacher_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  update public.mails set etat = 'a_traiter', pris_par = null, pris_le = null
  where fil = v.fil and etat = 'en_cours' and (pris_par = public.membre_courant_id() or public.est_admin());
end $$;

-- « C'est réglé » : le fil est réglé (on a répondu, ou rien à faire).
create function public.regler_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_par = public.membre_courant_id(), traite_le = now()
  where fil = v.fil and not sortant and etat in ('a_traiter', 'en_cours', 'ignore');
end $$;

-- Rouvrir un mail réglé ou écarté : il revient « à traiter ».
create function public.rouvrir_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  if v.sortant then
    raise exception 'Un mail envoyé ne se rouvre pas' using errcode = 'BT006';
  end if;
  update public.mails set etat = 'a_traiter', pris_par = null, pris_le = null, traite_par = null, traite_le = null where id = p_id;
end $$;

-- « Rien à faire » : publicité, notification automatique… Le mail reste consultable.
create function public.ignorer_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  update public.mails set etat = 'ignore', pris_par = null, pris_le = null, traite_par = public.membre_courant_id(), traite_le = now()
  where id = p_id and not sortant;
end $$;

-- Ranger le fil dans un dossier (ou le retirer avec null) : ses mails suivent.
create function public.ranger_mail(p_id uuid, p_dossier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_client uuid;
begin
  if p_dossier is not null then
    select client into v_client from public.dossiers where id = p_dossier;
    if not found then
      raise exception 'Dossier introuvable' using errcode = 'P0002';
    end if;
  end if;
  update public.mails set dossier = p_dossier, client = case when p_dossier is null then client else v_client end where fil = v.fil;
end $$;

-- « En tâche » : une tâche pour moi, rangée dans le dossier du mail, et le mail est à moi.
create function public.mail_en_tache(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_tache uuid;
begin
  v_tache := public.creer_tache(
    left('Répondre à ' || coalesce(v.de_nom, v.de_adresse), 150),
    nullif(left(v.objet, 500), ''), v_moi, null, v.dossier
  );
  update public.mails set tache = v_tache where id = p_id;
  if v.etat in ('a_traiter', 'en_cours') and (v.pris_par is null or v.pris_par = v_moi) then
    perform public.prendre_mail(p_id);
  end if;
  return v_tache;
end $$;

revoke all on function public.prendre_mail(uuid), public.lacher_mail(uuid), public.regler_mail(uuid), public.rouvrir_mail(uuid),
  public.ignorer_mail(uuid), public.ranger_mail(uuid, uuid), public.mail_en_tache(uuid) from public, anon;
grant execute on function public.prendre_mail(uuid), public.lacher_mail(uuid), public.regler_mail(uuid), public.rouvrir_mail(uuid),
  public.ignorer_mail(uuid), public.ranger_mail(uuid, uuid), public.mail_en_tache(uuid) to authenticated;

-- La recherche trouve aussi les mails (de qui, objet, début du texte), sauf les publicités.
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
