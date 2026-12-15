-- Ma boîte : chaque membre du bureau peut brancher son adresse de l'asso (prénom@). Ses mails sont
-- relevés comme ceux de contact@, dans la même table, marqués de sa boîte : lui seul les voit (ni les
-- autres membres, ni un administrateur, ni le journal). Partager un mail dans un dossier le montre au
-- bureau (cette conversation seulement). Le mot de passe de la boîte est gardé dans le coffre de la
-- base (Vault) : seul le serveur le lit, pour relever et répondre.

alter table public.mails add column boite uuid references public.membres (id) on delete cascade;
comment on column public.mails.boite is 'Vide : contact@ (le bureau). Sinon : la boîte perso de ce membre (lui seul la voit, sauf ce qu''il partage dans un dossier).';
alter table public.mails drop constraint mails_message_id_key;
alter table public.mails add constraint mails_message_boite unique nulls not distinct (message_id, boite);
create index mails_boite_idx on public.mails (boite, recu_le desc) where boite is not null;

drop policy "Le bureau voit les mails" on public.mails;
create policy "Chacun voit les mails qui le regardent" on public.mails for select to authenticated using (
  case when boite is null then (select public.est_du_bureau())
       else boite = (select public.membre_courant_id()) or (dossier is not null and (select public.est_du_bureau())) end
);

-- Le journal est lu par tout le bureau : une boîte perso n'y entre pas.
create or replace function public.journaliser_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (case when tg_op = 'DELETE' then old.boite else new.boite end) is not null then
    return coalesce(new, old);
  end if;
  insert into public.journal (auteur, action, objet, objet_id, avant, apres)
  values (
    public.membre_courant_id(), lower(tg_op), tg_table_name,
    case when tg_op = 'DELETE' then old.id::text else new.id::text end,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'texte' - 'pieces' end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'texte' - 'pieces' end
  );
  return coalesce(new, old);
end $$;

-- Les boîtes branchées : l'adresse seulement (le mot de passe est au coffre). Chacun ne voit que la sienne.
create table public.boites (
  membre uuid primary key references public.membres (id) on delete cascade,
  adresse text not null unique check (adresse ~ '^[^@\s]+@[^@\s]+$' and char_length(adresse) <= 320),
  branchee_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
comment on table public.boites is 'Les boîtes prénom@ branchées par les membres. Pas de journal : c''est leur affaire.';
alter table public.boites enable row level security;
revoke all on public.boites from anon, authenticated;
grant select on public.boites to authenticated;
create policy "Chacun voit sa boîte" on public.boites for select to authenticated using (membre = (select public.membre_courant_id()));

-- Brancher sa boîte (après que le serveur a testé la connexion). Changer d'adresse efface l'ancienne boîte de l'appli.
create function public.brancher_boite(p_adresse text, p_mot_de_passe text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_adresse text := lower(btrim(coalesce(p_adresse, '')));
  v_avant text;
  v_secret uuid;
begin
  perform public.exiger_bureau();
  if v_adresse !~ '^[^@\s]+@[^@\s]+$' or char_length(v_adresse) > 320 or char_length(coalesce(p_mot_de_passe, '')) not between 1 and 200 then
    raise exception 'Adresse ou mot de passe inattendu' using errcode = '22023';
  end if;
  if exists (select 1 from public.boites where adresse = v_adresse and membre <> v_moi) then
    raise exception 'Cette adresse est déjà branchée par un autre membre' using errcode = 'BT001';
  end if;
  select adresse into v_avant from public.boites where membre = v_moi;
  if v_avant is not null and v_avant <> v_adresse then
    delete from public.mails where boite = v_moi and dossier is null;
    delete from public.releve_courrier where boite like 'perso:' || v_moi || ':%';
  end if;
  insert into public.boites (membre, adresse) values (v_moi, v_adresse)
  on conflict (membre) do update set adresse = excluded.adresse, maj_le = now();
  select id into v_secret from vault.secrets where name = 'boite:' || v_moi;
  if v_secret is null then
    perform vault.create_secret(p_mot_de_passe, 'boite:' || v_moi, 'Mot de passe de la boîte mail d''un membre (relevé et réponses)');
  else
    perform vault.update_secret(v_secret, p_mot_de_passe);
  end if;
end $$;

-- Débrancher : la boîte quitte l'appli (les mails partagés dans un dossier y restent), le mot de passe est effacé.
create function public.debrancher_boite() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  delete from public.mails where boite = v_moi and dossier is null;
  delete from public.releve_courrier where boite like 'perso:' || v_moi || ':%';
  delete from vault.secrets where name = 'boite:' || v_moi;
  delete from public.boites where membre = v_moi;
end $$;

-- Pour l'écran de ma boîte : où en est son relevé.
create function public.releve_de_ma_boite() returns table (releve_le timestamptz, erreur text)
language sql stable security definer set search_path = '' as $$
  select min(r.releve_le), (array_agg(r.erreur order by r.maj_le desc) filter (where r.erreur is not null))[1]
  from public.releve_courrier r
  where r.boite like 'perso:' || public.membre_courant_id() || ':%'
  having count(*) > 0
$$;

-- Le relevé de contact@ seul (les boîtes perso ont le leur).
create or replace function public.dernier_releve() returns table (releve_le timestamptz, erreur text, maj_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select min(r.releve_le), (array_agg(r.erreur order by r.maj_le desc) filter (where r.erreur is not null))[1], max(r.maj_le)
  from public.releve_courrier r
  where r.boite in ('INBOX', 'ENVOYES') and public.est_du_bureau()
  having count(*) > 0
$$;

-- Le serveur seul : les boîtes à relever (membres actifs), et le mot de passe d'une boîte pour répondre.
create function public.boites_a_relever() returns table (membre uuid, adresse text, mot_de_passe text)
language sql stable security definer set search_path = '' as $$
  select b.membre, b.adresse, s.decrypted_secret
  from public.boites b
  join public.membres m on m.id = b.membre and m.actif and m.role <> 'formateur'
  join vault.decrypted_secrets s on s.name = 'boite:' || b.membre
$$;
create function public.acces_boite(p_membre uuid) returns table (adresse text, mot_de_passe text)
language sql stable security definer set search_path = '' as $$
  select b.adresse, s.decrypted_secret
  from public.boites b join vault.decrypted_secrets s on s.name = 'boite:' || b.membre
  where b.membre = p_membre
$$;

drop function public.ranger_mails(jsonb);
create function public.ranger_mails(p_mails jsonb, p_boite uuid default null) returns jsonb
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
  v_bin uuid;
  v_qui text;
  v_m record;
  v_ajoutes int := 0;
  v_ranges int := 0;
begin
  if jsonb_typeof(p_mails) <> 'array' or jsonb_array_length(p_mails) > 100 then
    raise exception 'Lot de mails inattendu' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(p_mails) loop
    continue when exists (select 1 from public.mails where message_id = e ->> 'message_id' and boite is not distinct from p_boite);
    v_fil := coalesce(nullif(e ->> 'fil', ''), e ->> 'message_id');
    v_sortant := coalesce((e ->> 'sortant')::boolean, false);
    v_recu := (e ->> 'recu_le')::timestamptz;
    v_reference := nullif(e ->> 'reference', '');
    v_publicite := coalesce((e ->> 'publicite')::boolean, false) and not v_sortant;
    -- L'autre partie : l'expéditeur d'un mail reçu, le premier destinataire d'un mail envoyé.
    v_adresse := lower(case when v_sortant then e -> 'a' ->> 0 else e ->> 'de_adresse' end);
    v_dossier := null;
    v_client := null;

    -- Une conversation déjà rangée (ou partagée, pour une boîte perso) : ses nouveaux mails suivent.
    select m.dossier, m.client into v_dossier, v_client from public.mails m
    where m.fil = v_fil and m.boite is not distinct from p_boite and (m.dossier is not null or m.client is not null) order by m.recu_le desc limit 1;
    -- Une boîte perso n'est jamais rangée toute seule : partager reste un geste de son propriétaire.
    if v_dossier is null and v_reference is not null and p_boite is null then
      select coalesce(
        (select dossier from public.devis where numero = v_reference),
        (select dossier from public.factures where numero = v_reference),
        (select f.dossier from public.avoirs a join public.factures f on f.id = a.facture where a.numero = v_reference)
      ) into v_dossier;
    end if;
    if v_dossier is null and v_client is null and v_adresse is not null and not v_publicite and p_boite is null then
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
      -- Déjà répondu : la réponse (relevée dans les envoyés) est arrivée avant le mail lui-même.
      when exists (select 1 from public.mails r where r.fil = v_fil and r.boite is not distinct from p_boite and r.sortant and r.recu_le >= v_recu) then 'traite'
      else 'a_traiter' end;

    insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, pieces, publicite, reference,
                              dossier, client, etat, traite_le, uid_imap, boite)
    values (e ->> 'message_id', v_fil, v_sortant, nullif(left(e ->> 'de_nom', 200), ''), left(lower(e ->> 'de_adresse'), 320),
            coalesce(array(select lower(left(x, 320)) from jsonb_array_elements_text(e -> 'a') as x limit 50), '{}'),
            left(coalesce(e ->> 'objet', ''), 500), v_recu, left(coalesce(e ->> 'texte', ''), 20000), coalesce(e -> 'pieces', '[]'),
            v_publicite, v_reference, v_dossier, v_client, v_etat, case when v_etat = 'traite' then now() end, (e ->> 'uid')::bigint, p_boite)
    returning id into v_id;
    v_ajoutes := v_ajoutes + 1;
    if v_dossier is not null or v_client is not null then
      v_ranges := v_ranges + 1;
    end if;

    if v_sortant then
      -- Une réponse est partie (depuis l'appli ou la boîte) : les mails reçus avant, dans ce fil, sont réglés.
      update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_le = now()
      where fil = v_fil and boite is not distinct from p_boite and not sortant and etat in ('a_traiter', 'en_cours') and recu_le <= v_recu;
    elsif v_etat = 'a_traiter' and v_recu > now() - interval '1 day' and p_boite is not null then
      -- Ma boîte : moi seul suis prévenu.
      v_qui := coalesce(nullif(e ->> 'de_nom', ''), e ->> 'de_adresse');
      perform public.notifier(p_boite, 'courrier', left(v_qui, 80) || ' t''a écrit', left(coalesce(e ->> 'objet', ''), 200), '/boite/' || v_id, 'boite:' || v_fil);
    elsif v_etat = 'a_traiter' and v_recu > now() - interval '1 day' then
      -- Prévenir : le responsable du dossier, sinon tout le bureau (regroupé).
      select d.responsable, d.binome into v_resp, v_bin from public.dossiers d where d.id = v_dossier;
      v_qui := coalesce((select c.nom from public.clients c where c.id = v_client), nullif(e ->> 'de_nom', ''), e ->> 'de_adresse');
      if v_resp is not null then
        perform public.notifier(v_resp, 'courrier', left(v_qui, 80) || ' a écrit', left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'mail:' || v_fil);
        perform public.notifier(v_bin, 'courrier', left(v_qui, 80) || ' a écrit', left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'mail:' || v_fil);
      else
        for v_m in select id from public.membres where actif and role <> 'formateur' loop
          perform public.notifier(v_m.id, 'courrier', 'Nouveau mail de ' || left(v_qui, 80), left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'courrier');
        end loop;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ajoutes', v_ajoutes, 'ranges', v_ranges);
end $$;

revoke all on function public.ranger_mails(jsonb, uuid), public.boites_a_relever(), public.acces_boite(uuid) from public, anon, authenticated;
grant execute on function public.ranger_mails(jsonb, uuid), public.boites_a_relever(), public.acces_boite(uuid) to service_role;
revoke all on function public.brancher_boite(text, text), public.debrancher_boite(), public.releve_de_ma_boite() from public, anon;
grant execute on function public.brancher_boite(text, text), public.debrancher_boite(), public.releve_de_ma_boite() to authenticated;

-- Les gestes sur un mail : contact@ pour le bureau ; une boîte perso pour son propriétaire seul.
-- Un geste sur « toute la conversation » ne touche jamais une autre boîte.
create or replace function public.exiger_mail(p_id uuid) returns public.mails
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.mails;
begin
  select * into v from public.mails where id = p_id;
  if not found then
    raise exception 'Mail introuvable' using errcode = 'P0002';
  end if;
  if v.boite is null then
    perform public.exiger_bureau();
  elsif v.boite is distinct from public.membre_courant_id() then
    raise exception 'Ce mail est dans la boîte d''un autre membre' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function public.prendre_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_autre text;
begin
  if v.boite is not null then
    return; -- ma boîte : elle est déjà à moi
  end if;
  select mb.prenom into v_autre from public.mails m join public.membres mb on mb.id = m.pris_par
  where m.fil = v.fil and m.boite is null and m.etat = 'en_cours' and m.pris_par <> v_moi limit 1;
  if v_autre is not null then
    raise exception '% s''en occupe déjà', v_autre using errcode = 'BT001';
  end if;
  update public.mails set etat = 'en_cours', pris_par = v_moi, pris_le = now(), traite_par = null, traite_le = null
  where fil = v.fil and boite is null and not sortant and etat in ('a_traiter', 'en_cours');
  if not found then
    update public.mails set etat = 'en_cours', pris_par = v_moi, pris_le = now(), traite_par = null, traite_le = null where id = p_id;
  end if;
end $$;

create or replace function public.lacher_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  update public.mails set etat = 'a_traiter', pris_par = null, pris_le = null
  where fil = v.fil and boite is not distinct from v.boite and etat = 'en_cours' and (pris_par = public.membre_courant_id() or public.est_admin());
end $$;

create or replace function public.regler_mail(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
begin
  update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_par = public.membre_courant_id(), traite_le = now()
  where fil = v.fil and boite is not distinct from v.boite and not sortant and etat in ('a_traiter', 'en_cours', 'ignore');
end $$;

create or replace function public.ranger_mail(p_id uuid, p_dossier uuid) returns void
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
  update public.mails set dossier = p_dossier, client = case when p_dossier is null then (case when boite is null then client end) else v_client end
  where fil = v.fil and boite is not distinct from v.boite;
end $$;

-- « En tâche » : la tâche est vue du bureau ; pour un mail de ma boîte pas partagé, elle ne dit pas de qui.
create or replace function public.mail_en_tache(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_prive boolean := v.boite is not null and v.dossier is null;
  v_tache uuid;
begin
  v_tache := public.creer_tache(
    case when v_prive then 'Répondre à un mail de ma boîte' else left('Répondre à ' || coalesce(v.de_nom, v.de_adresse), 150) end,
    case when v_prive then null else nullif(left(v.objet, 500), '') end, v_moi, null, v.dossier
  );
  update public.mails set tache = v_tache where id = p_id;
  if v.boite is null and v.etat in ('a_traiter', 'en_cours') and (v.pris_par is null or v.pris_par = v_moi) then
    perform public.prendre_mail(p_id);
  end if;
  return v_tache;
end $$;

create or replace function public.noter_reponse(p_id uuid, p_message_id text, p_de text, p_a text[], p_objet text, p_texte text, p_pieces jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_nouveau uuid;
begin
  if p_message_id !~ '^<[^<>\s]+>$' or char_length(p_message_id) > 900 or p_de !~ '^[^@\s]+@[^@\s]+$' or cardinality(p_a) not between 1 and 10
     or jsonb_typeof(coalesce(p_pieces, '[]')) <> 'array' or jsonb_array_length(coalesce(p_pieces, '[]')) > 10 then
    raise exception 'Réponse inattendue' using errcode = '22023';
  end if;
  insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, pieces, reference, dossier, client,
                            etat, traite_par, traite_le, envoye_par, boite)
  values (p_message_id, v.fil, true, case when v.boite is null then 'SimTech-VO' end, lower(p_de), array(select lower(left(x, 320)) from unnest(p_a) as x),
          left(coalesce(p_objet, ''), 500), now(), left(coalesce(p_texte, ''), 20000), coalesce(p_pieces, '[]'), v.reference, v.dossier, v.client,
          'traite', v_moi, now(), v_moi, v.boite)
  on conflict (message_id, boite) do nothing
  returning id into v_nouveau;
  update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_par = v_moi, traite_le = now()
  where fil = v.fil and boite is not distinct from v.boite and not sortant and etat in ('a_traiter', 'en_cours');
  return v_nouveau;
end $$;
