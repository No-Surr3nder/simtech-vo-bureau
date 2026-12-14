-- Étape 2 : les notifications. Une notification = quelque chose à faire ou à savoir, jamais deux fois.
-- Elles naissent dans la base (déclencheurs), au moment du geste : tâche confiée, mot laissé,
-- réunion ajoutée ou déplacée, message reçu (regroupés par discussion tant qu'ils ne sont pas lus).
-- L'envoi sur le téléphone est fait par le serveur de l'appli, qui seul lit les abonnements.

create type public.categorie_notification as enum ('taches', 'agenda', 'messages');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  membre uuid not null references public.membres (id) on delete cascade,
  categorie public.categorie_notification not null,
  titre text not null,
  texte text,
  lien text not null check (lien ~ '^/[a-z0-9/_-]*$'),
  regroupement text,
  nombre integer not null default 1,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  lu_le timestamptz,
  pousse_le timestamptz
);
comment on table public.notifications is 'Ce que chacun doit savoir. Lecture : soi seul. Création : déclencheurs. pousse_le : envoyée (ou volontairement non envoyée) sur le téléphone.';
create index notifications_membre_idx on public.notifications (membre, cree_le desc);
create index notifications_a_pousser_idx on public.notifications (cree_le) where pousse_le is null;
create index notifications_regroupement_idx on public.notifications (membre, regroupement) where lu_le is null;

create table public.preferences_notifications (
  membre uuid primary key references public.membres (id) on delete cascade,
  telephone jsonb not null default '{"taches": true, "agenda": true, "messages": true}',
  heures_calmes boolean not null default true,
  maj_le timestamptz not null default now()
);

create table public.abonnements_push (
  id uuid primary key default gen_random_uuid(),
  membre uuid not null references public.membres (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  appareil text,
  cree_le timestamptz not null default now()
);
create index abonnements_push_membre_idx on public.abonnements_push (membre);

-- Clés du serveur (clé d'envoi des notifications). Aucun accès pour les personnes connectées :
-- seul le serveur de l'appli, avec sa clé secrète, la lit.
create table public.secrets_serveur (
  cle text primary key,
  valeur text not null,
  cree_le timestamptz not null default now()
);

alter table public.notifications enable row level security;
alter table public.preferences_notifications enable row level security;
alter table public.abonnements_push enable row level security;
alter table public.secrets_serveur enable row level security;
revoke all on public.notifications, public.preferences_notifications, public.abonnements_push, public.secrets_serveur from anon, authenticated;
grant select on public.notifications, public.preferences_notifications, public.abonnements_push to authenticated;

create policy "Chacun lit ses notifications" on public.notifications for select to authenticated using (membre = (select public.membre_courant_id()));
create policy "Chacun lit ses réglages de notifications" on public.preferences_notifications for select to authenticated using (membre = (select public.membre_courant_id()));
create policy "Chacun voit ses appareils" on public.abonnements_push for select to authenticated using (membre = (select public.membre_courant_id()));

-- Créer (ou regrouper) une notification. Jamais pour l'auteur du geste, jamais pour un accès retiré.
create function public.notifier(p_membre uuid, p_categorie public.categorie_notification, p_titre text, p_texte text, p_lien text, p_regroupement text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_membre is null or p_membre = public.membre_courant_id()
     or not exists (select 1 from public.membres where id = p_membre and actif) then
    return;
  end if;
  if p_regroupement is not null then
    update public.notifications
    set titre = p_titre, texte = p_texte, nombre = nombre + 1, maj_le = now()
    where membre = p_membre and regroupement = p_regroupement and lu_le is null;
    if found then
      return;
    end if;
  end if;
  insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
  values (p_membre, p_categorie, left(p_titre, 160), left(p_texte, 300), p_lien, p_regroupement);
end $$;
revoke all on function public.notifier(uuid, public.categorie_notification, text, text, text, text) from public, anon, authenticated;

create function public.prenom_acteur() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select prenom from public.membres where id = public.membre_courant_id()), 'Quelqu''un')
$$;
revoke all on function public.prenom_acteur() from public, anon, authenticated;

-- Tâches : confiée à toi, à prendre, finie (pour qui l'a créée), un mot laissé.
create function public.notifier_taches() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lien text := '/taches/' || new.id;
  v_m record;
begin
  if tg_op = 'INSERT' then
    if new.responsable is not null then
      perform public.notifier(new.responsable, 'taches', public.prenom_acteur() || ' t’a confié une tâche', new.titre, v_lien);
    else
      for v_m in select id from public.membres where actif and role <> 'formateur' loop
        perform public.notifier(v_m.id, 'taches', 'Nouvelle tâche à prendre', new.titre, v_lien);
      end loop;
    end if;
  else
    if new.responsable is distinct from old.responsable and new.responsable is not null then
      perform public.notifier(new.responsable, 'taches', public.prenom_acteur() || ' t’a confié une tâche', new.titre, v_lien);
    end if;
    if new.etat = 'fini' and old.etat <> 'fini' and new.cree_par is distinct from new.responsable then
      perform public.notifier(new.cree_par, 'taches', public.prenom_acteur() || ' a fini une tâche', new.titre, v_lien);
    end if;
  end if;
  return new;
end $$;
create trigger taches_notifications after insert or update on public.taches for each row execute function public.notifier_taches();

create function public.notifier_mots() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tache record;
begin
  select id, titre, responsable, cree_par into v_tache from public.taches where id = new.tache;
  perform public.notifier(v_tache.responsable, 'taches', public.prenom_acteur() || ' a laissé un mot', v_tache.titre || ' : ' || new.texte, '/taches/' || v_tache.id, 'mot:' || v_tache.id);
  if v_tache.cree_par is distinct from v_tache.responsable then
    perform public.notifier(v_tache.cree_par, 'taches', public.prenom_acteur() || ' a laissé un mot', v_tache.titre || ' : ' || new.texte, '/taches/' || v_tache.id, 'mot:' || v_tache.id);
  end if;
  return new;
end $$;
create trigger taches_mots_notifications after insert on public.taches_mots for each row execute function public.notifier_mots();

-- Agenda : réunion ou formation ajoutée, déplacée ou annulée. Tout le bureau est prévenu.
create function public.quand_court(p_jour date, p_heure time) returns text
language sql stable set search_path = '' as $$
  select 'le ' || to_char(p_jour, 'DD/MM') || coalesce(' à ' || to_char(p_heure, 'HH24"h"MI'), '')
$$;

create function public.notifier_agenda() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_titre text;
  v_m record;
begin
  if new.sorte = 'absence' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_titre := case new.sorte when 'reunion' then 'Nouvelle réunion' else 'Nouvelle formation' end;
  elsif new.annule_le is not null and old.annule_le is null then
    v_titre := case new.sorte when 'reunion' then 'Réunion annulée' else 'Formation annulée' end;
  elsif new.jour is distinct from old.jour or new.heure_debut is distinct from old.heure_debut then
    v_titre := case new.sorte when 'reunion' then 'Réunion déplacée' else 'Formation déplacée' end;
  else
    return new;
  end if;
  for v_m in select id from public.membres where actif and role <> 'formateur' loop
    perform public.notifier(v_m.id, 'agenda', v_titre, new.titre || ', ' || public.quand_court(new.jour, new.heure_debut), '/agenda/' || new.id);
  end loop;
  return new;
end $$;
create trigger evenements_notifications after insert or update on public.evenements for each row execute function public.notifier_agenda();

-- Messages : un message reçu ; les suivants de la même discussion se regroupent tant qu'on n'a pas lu.
create function public.notifier_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_fil record;
  v_m record;
  v_texte text := public.prenom_acteur() || ' : ' || left(new.texte, 200);
begin
  select id, titre, general into v_fil from public.fils where id = new.fil;
  if v_fil.general then
    for v_m in select id from public.membres where actif and role <> 'formateur' loop
      perform public.notifier(v_m.id, 'messages', v_fil.titre, v_texte, '/messages/' || v_fil.id, 'fil:' || v_fil.id);
    end loop;
  else
    for v_m in select membre as id from public.fils_membres where fil = v_fil.id loop
      perform public.notifier(v_m.id, 'messages', v_fil.titre, v_texte, '/messages/' || v_fil.id, 'fil:' || v_fil.id);
    end loop;
  end if;
  return new;
end $$;
create trigger messages_notifications after insert on public.messages for each row execute function public.notifier_messages();

-- Lire une discussion, c'est aussi lire ses notifications.
create function public.lire_notifications_du_fil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications set lu_le = now()
  where membre = new.membre and regroupement = 'fil:' || new.fil and lu_le is null;
  return new;
end $$;
create trigger lectures_notifications after insert or update on public.lectures for each row execute function public.lire_notifications_du_fil();

revoke all on function public.notifier_taches(), public.notifier_mots(), public.notifier_agenda(), public.notifier_messages(), public.lire_notifications_du_fil()
from public, anon, authenticated;

-- Ce que fait chacun depuis l'appli.
create function public.marquer_notifications_lues(p_ids uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set lu_le = now()
  where membre = public.membre_courant_id() and lu_le is null and (p_ids is null or id = any (p_ids))
$$;

create function public.regler_notifications(p_telephone jsonb, p_heures_calmes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  insert into public.preferences_notifications (membre, telephone, heures_calmes)
  values (v_moi, jsonb_build_object(
    'taches', coalesce((p_telephone ->> 'taches')::boolean, true),
    'agenda', coalesce((p_telephone ->> 'agenda')::boolean, true),
    'messages', coalesce((p_telephone ->> 'messages')::boolean, true)), coalesce(p_heures_calmes, true))
  on conflict (membre) do update set telephone = excluded.telephone, heures_calmes = excluded.heures_calmes, maj_le = now();
end $$;

create function public.enregistrer_abonnement(p_endpoint text, p_p256dh text, p_auth text, p_appareil text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  insert into public.abonnements_push (membre, endpoint, p256dh, auth, appareil)
  values (v_moi, p_endpoint, p_p256dh, p_auth, left(p_appareil, 80))
  on conflict (endpoint) do update set membre = excluded.membre, p256dh = excluded.p256dh, auth = excluded.auth, appareil = excluded.appareil, cree_le = now();
end $$;

create function public.retirer_abonnement(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.abonnements_push where endpoint = p_endpoint and membre = public.membre_courant_id()
$$;

revoke all on function
  public.marquer_notifications_lues(uuid[]), public.regler_notifications(jsonb, boolean),
  public.enregistrer_abonnement(text, text, text, text), public.retirer_abonnement(text)
from public, anon;
grant execute on function
  public.marquer_notifications_lues(uuid[]), public.regler_notifications(jsonb, boolean),
  public.enregistrer_abonnement(text, text, text, text), public.retirer_abonnement(text)
to authenticated;

-- Pour le serveur seul (clé secrète) : ce qui reste à envoyer sur les téléphones, selon les
-- réglages de chacun. Pendant les heures calmes (21 h – 7 h et le dimanche, heure de Paris),
-- rien ne sonne : la notification reste dans l'appli.
create function public.notifications_a_pousser() returns table (
  notification uuid, titre text, texte text, lien text, nombre integer, endpoint text, p256dh text, auth text, calme boolean
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.titre, n.texte, n.lien, n.nombre, a.endpoint, a.p256dh, a.auth,
    coalesce(p.heures_calmes, true) and (
      extract(hour from now() at time zone 'Europe/Paris') >= 21
      or extract(hour from now() at time zone 'Europe/Paris') < 7
      or extract(isodow from now() at time zone 'Europe/Paris') = 7
    )
  from public.notifications n
  join public.abonnements_push a on a.membre = n.membre
  left join public.preferences_notifications p on p.membre = n.membre
  where n.pousse_le is null and n.lu_le is null and n.cree_le > now() - interval '6 hours'
    and coalesce((p.telephone ->> n.categorie::text)::boolean, true)
  limit 200
$$;

-- Seulement celles qu'on vient de traiter : une notification née entre-temps attend le prochain passage.
create function public.marquer_poussees(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set pousse_le = now() where id = any (p_ids) and pousse_le is null
$$;

create function public.supprimer_abonnement_mort(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.abonnements_push where endpoint = p_endpoint
$$;

-- Les rappels de la veille : réunions et formations de demain, tâches à rendre demain.
-- Sans doublon : un rappel par personne, par objet et par jour.
create function public.generer_rappels() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_demain date := (now() at time zone 'Europe/Paris')::date + 1;
  v_nombre integer := 0;
  v_e record;
  v_t record;
  v_m record;
begin
  for v_e in select id, sorte, titre, jour, heure_debut from public.evenements
             where jour = v_demain and sorte <> 'absence' and annule_le is null loop
    for v_m in select m.id from public.membres m where m.actif and m.role <> 'formateur'
               and not exists (select 1 from public.presences p where p.evenement = v_e.id and p.membre = m.id and not p.vient) loop
      if not exists (select 1 from public.notifications where membre = v_m.id and regroupement = 'rappel:' || v_e.id) then
        insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
        values (v_m.id, 'agenda', 'Demain : ' || v_e.titre, coalesce('À ' || to_char(v_e.heure_debut, 'HH24"h"MI'), 'Toute la journée'), '/agenda/' || v_e.id, 'rappel:' || v_e.id);
        v_nombre := v_nombre + 1;
      end if;
    end loop;
  end loop;
  for v_t in select id, titre, responsable from public.taches where echeance = v_demain and etat <> 'fini' and responsable is not null loop
    if not exists (select 1 from public.notifications where membre = v_t.responsable and regroupement = 'rappel:' || v_t.id) then
      insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
      values (v_t.responsable, 'taches', 'À faire pour demain', v_t.titre, '/taches/' || v_t.id, 'rappel:' || v_t.id);
      v_nombre := v_nombre + 1;
    end if;
  end loop;
  return v_nombre;
end $$;

revoke all on function public.notifications_a_pousser(), public.marquer_poussees(uuid[]), public.supprimer_abonnement_mort(text), public.generer_rappels()
from public, anon, authenticated;
grant execute on function public.notifications_a_pousser(), public.marquer_poussees(uuid[]), public.supprimer_abonnement_mort(text), public.generer_rappels()
to service_role;
grant select, insert on public.secrets_serveur to service_role;
