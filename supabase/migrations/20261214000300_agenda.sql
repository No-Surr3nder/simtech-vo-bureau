-- Étape 2 : l'agenda. Réunions, formations, absences ; « je viens » ou « je ne peux pas » ;
-- et un lien personnel pour voir l'agenda du Bureau dans le calendrier de son téléphone.
-- Les heures sont celles de Paris (date et heure locales, sans fuseau à convertir).

create type public.sorte_evenement as enum ('reunion', 'formation', 'absence');

create table public.evenements (
  id uuid primary key default gen_random_uuid(),
  sorte public.sorte_evenement not null,
  titre text not null check (char_length(btrim(titre)) between 1 and 160),
  jour date not null,
  jour_fin date,
  heure_debut time,
  heure_fin time,
  lieu text check (lieu is null or char_length(lieu) <= 300),
  note text check (note is null or char_length(note) <= 2000),
  a_confirmer boolean not null default false,
  membre uuid references public.membres (id),
  cree_par uuid not null references public.membres (id),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  annule_le timestamptz,
  constraint evenements_fin_apres_debut check (jour_fin is null or jour_fin >= jour),
  constraint evenements_heures check (heure_fin is null or heure_debut is not null),
  constraint evenements_meme_jour check (heure_fin is null or jour_fin is not null or heure_fin > heure_debut),
  constraint evenements_absence check ((sorte = 'absence') = (membre is not null))
);
comment on table public.evenements is 'Agenda du bureau. Heures de Paris. membre : la personne absente (absences seulement). annule_le : annulé, mais gardé.';
create index evenements_jour_idx on public.evenements (jour);
create index evenements_cree_par_idx on public.evenements (cree_par);

create table public.presences (
  id uuid primary key default gen_random_uuid(),
  evenement uuid not null references public.evenements (id) on delete cascade,
  membre uuid not null references public.membres (id),
  vient boolean not null,
  le timestamptz not null default now(),
  unique (evenement, membre)
);
comment on table public.presences is 'Réponses « je viens » / « je ne peux pas » aux réunions et formations.';
create index presences_membre_idx on public.presences (membre);

create table public.calendriers (
  membre uuid primary key references public.membres (id) on delete cascade,
  jeton text not null unique check (jeton ~ '^[0-9a-f]{48}$'),
  cree_le timestamptz not null default now()
);
comment on table public.calendriers is 'Lien personnel d''abonnement au calendrier. Chacun ne voit que le sien. Non journalisé : le jeton est un secret.';

alter table public.evenements enable row level security;
alter table public.presences enable row level security;
alter table public.calendriers enable row level security;
revoke all on public.evenements, public.presences, public.calendriers from anon, authenticated;
grant select on public.evenements, public.presences, public.calendriers to authenticated;

-- Les formateurs auront leurs sessions à l'étape 4 : pour l'instant, l'agenda est au bureau.
create policy "Le bureau voit l'agenda" on public.evenements
  for select to authenticated using (public.est_du_bureau());
create policy "Le bureau voit qui vient" on public.presences
  for select to authenticated using (public.est_du_bureau());
create policy "Chacun voit son lien de calendrier" on public.calendriers
  for select to authenticated using (membre = (select public.membre_courant_id()));

create trigger evenements_maj_le before update on public.evenements
  for each row execute function public.toucher_maj_le();
create trigger evenements_journal after insert or update or delete on public.evenements
  for each row execute function public.journaliser();
create trigger presences_journal after insert or update or delete on public.presences
  for each row execute function public.journaliser();

create function public.exiger_bureau() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.est_du_bureau() then
    raise exception 'Réservé au bureau' using errcode = '42501';
  end if;
end $$;
revoke all on function public.exiger_bureau() from public, anon, authenticated;

-- Créer ou modifier : le bureau. Une absence prend le prénom de la personne pour titre.
create function public.enregistrer_evenement(
  p_id uuid, p_sorte public.sorte_evenement, p_titre text, p_jour date, p_jour_fin date,
  p_heure_debut time, p_heure_fin time, p_lieu text, p_note text, p_a_confirmer boolean, p_membre uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_titre text := btrim(coalesce(p_titre, ''));
  v_membre uuid := case when p_sorte = 'absence' then coalesce(p_membre, public.membre_courant_id()) end;
begin
  perform public.exiger_bureau();
  if v_membre is not null then
    perform public.exiger_membre_actif(v_membre);
    if v_titre = '' then
      select m.prenom || ' absent' into v_titre from public.membres m where m.id = v_membre;
    end if;
  end if;
  if v_id is null then
    insert into public.evenements (sorte, titre, jour, jour_fin, heure_debut, heure_fin, lieu, note, a_confirmer, membre, cree_par)
    values (p_sorte, v_titre, p_jour, nullif(p_jour_fin, p_jour), p_heure_debut, p_heure_fin,
            nullif(btrim(p_lieu), ''), nullif(btrim(p_note), ''), coalesce(p_a_confirmer, false) and p_sorte <> 'absence',
            v_membre, public.membre_courant_id())
    returning id into v_id;
  else
    update public.evenements set
      sorte = p_sorte, titre = v_titre, jour = p_jour, jour_fin = nullif(p_jour_fin, p_jour),
      heure_debut = p_heure_debut, heure_fin = p_heure_fin,
      lieu = nullif(btrim(p_lieu), ''), note = nullif(btrim(p_note), ''),
      a_confirmer = coalesce(p_a_confirmer, false) and p_sorte <> 'absence', membre = v_membre
    where id = v_id;
    if not found then
      raise exception 'Événement introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;

-- Annuler (ou rétablir) : l'événement reste visible, barré. Rien ne disparaît.
create function public.annuler_evenement(p_id uuid, p_annule boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.evenements set annule_le = case when p_annule then coalesce(annule_le, now()) end where id = p_id;
  if not found then
    raise exception 'Événement introuvable' using errcode = 'P0002';
  end if;
end $$;

-- « Je viens » / « Je ne peux pas », pour soi. Pas pour une absence.
create function public.repondre_presence(p_id uuid, p_vient boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  perform public.exiger_bureau();
  if not exists (select 1 from public.evenements where id = p_id and sorte <> 'absence') then
    raise exception 'Événement introuvable' using errcode = 'P0002';
  end if;
  insert into public.presences (evenement, membre, vient) values (p_id, v_moi, p_vient)
  on conflict (evenement, membre) do update set vient = excluded.vient, le = now()
  where public.presences.vient is distinct from excluded.vient;
end $$;

-- Le lien de calendrier : un nouveau jeton coupe l'ancien.
create function public.creer_lien_calendrier() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_jeton text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  perform public.exiger_bureau();
  insert into public.calendriers (membre, jeton) values (public.membre_courant_id(), v_jeton)
  on conflict (membre) do update set jeton = excluded.jeton, cree_le = now();
  return v_jeton;
end $$;

create function public.couper_lien_calendrier() returns void
language sql security definer set search_path = '' as $$
  delete from public.calendriers where membre = public.membre_courant_id()
$$;

-- Ce que lit l'appli de calendrier, sans session : le jeton suffit, s'il appartient à un
-- membre du bureau toujours actif. Réunions, formations et absences de 60 jours avant à un an
-- après, et les échéances des tâches de cette personne.
create function public.flux_calendrier(p_jeton text) returns table (
  uid text, sorte text, titre text, jour date, jour_fin date, heure_debut time, heure_fin time,
  lieu text, note text, a_confirmer boolean, annule boolean, maj_le timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_membre uuid;
begin
  select c.membre into v_membre
  from public.calendriers c join public.membres m on m.id = c.membre
  where c.jeton = p_jeton and m.actif and m.role <> 'formateur';
  if v_membre is null then
    return;
  end if;
  return query
    select 'evenement-' || e.id::text, e.sorte::text, e.titre, e.jour, e.jour_fin, e.heure_debut, e.heure_fin,
           e.lieu, e.note, e.a_confirmer, e.annule_le is not null, e.maj_le
    from public.evenements e
    where coalesce(e.jour_fin, e.jour) >= current_date - 60 and e.jour <= current_date + 366
  union all
    select 'tache-' || t.id::text, 'echeance', 'À faire : ' || t.titre, t.echeance, null::date, null::time, null::time,
           null::text, t.note, false, false, t.maj_le
    from public.taches t
    where t.responsable = v_membre and t.etat <> 'fini' and t.echeance is not null
      and t.echeance >= current_date - 60;
end $$;

revoke all on function
  public.enregistrer_evenement(uuid, public.sorte_evenement, text, date, date, time, time, text, text, boolean, uuid),
  public.annuler_evenement(uuid, boolean),
  public.repondre_presence(uuid, boolean),
  public.creer_lien_calendrier(),
  public.couper_lien_calendrier(),
  public.flux_calendrier(text)
from public, anon;
grant execute on function
  public.enregistrer_evenement(uuid, public.sorte_evenement, text, date, date, time, time, text, text, boolean, uuid),
  public.annuler_evenement(uuid, boolean),
  public.repondre_presence(uuid, boolean),
  public.creer_lien_calendrier(),
  public.couper_lien_calendrier()
to authenticated;
-- Le flux est lu sans session, par l'appli de calendrier : seul le jeton ouvre la porte.
grant execute on function public.flux_calendrier(text) to anon, authenticated;
