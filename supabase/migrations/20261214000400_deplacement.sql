-- Étape 2 : le déplacement d'une formation. Les règles votées (départ, zones, nuitée, taux au km)
-- vivent dans « reglages » ; chaque formation garde son trajet (calculé par l'IGN) et ses frais réels.

create table public.reglages (
  id uuid not null unique default gen_random_uuid(),
  cle text primary key check (cle ~ '^[a-z_]{2,40}$'),
  valeur jsonb not null,
  maj_le timestamptz not null default now()
);
comment on table public.reglages is 'Règles de l''asso votées par le bureau (déplacement…). Lecture : le bureau. Écriture : les administrateurs, par fonction.';

alter table public.reglages enable row level security;
revoke all on public.reglages from anon, authenticated;
grant select on public.reglages to authenticated;
create policy "Le bureau lit les réglages" on public.reglages for select to authenticated using (public.est_du_bureau());
create trigger reglages_maj_le before update on public.reglages for each row execute function public.toucher_maj_le();
create trigger reglages_journal after insert or update or delete on public.reglages for each row execute function public.journaliser();

-- Les forfaits votés par le bureau le 7 décembre 2026 (simtech-vo-asso, association/tarifs.json).
-- Le taux au km n'est pas voté : il reste vide, et l'appli affiche « [à compléter] ».
insert into public.reglages (cle, valeur) values ('deplacement', jsonb_build_object(
  'depart', jsonb_build_object('libelle', 'Melun', 'lon', 2.655743, 'lat', 48.541332),
  'mesure', 'route',
  'zones', jsonb_build_array(
    jsonb_build_object('numero', 1, 'jusqua_km', 50, 'prix', 0),
    jsonb_build_object('numero', 2, 'jusqua_km', 150, 'prix', 150),
    jsonb_build_object('numero', 3, 'jusqua_km', 350, 'prix', 350),
    jsonb_build_object('numero', 4, 'jusqua_km', null, 'prix', 450)
  ),
  'nuitee', 110,
  'taux_km', null,
  'vote_le', '2026-12-07'
));

-- Le taux au km se règle par un administrateur, une fois voté. Vide = pas encore voté.
create function public.regler_taux_km(p_taux numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  if p_taux is not null and (p_taux <= 0 or p_taux > 5) then
    raise exception 'Taux au km hors des limites' using errcode = '22023';
  end if;
  update public.reglages set valeur = jsonb_set(valeur, '{taux_km}', coalesce(to_jsonb(p_taux), 'null'::jsonb))
  where cle = 'deplacement';
end $$;

-- Le trajet et les frais réels d'une formation.
alter table public.evenements
  add column lieu_lon double precision,
  add column lieu_lat double precision,
  add column trajet_km numeric(7, 1) check (trajet_km is null or trajet_km >= 0),
  add column trajet_minutes integer check (trajet_minutes is null or trajet_minutes >= 0),
  add column peages numeric(8, 2) check (peages is null or peages >= 0),
  add column voitures smallint not null default 1 check (voitures between 1 and 10),
  add column nuitees smallint not null default 0 check (nuitees between 0 and 60),
  add constraint evenements_coordonnees check ((lieu_lon is null) = (lieu_lat is null));
comment on column public.evenements.trajet_km is 'Distance par la route depuis le départ des réglages, aller, calculée par l''IGN.';
comment on column public.evenements.nuitees is 'Nuitées payées par l''asso (0 si le SDIS loge les formateurs).';

-- Le serveur calcule le trajet (IGN) puis l'enregistre ici. Sans lieu : tout s'efface.
create function public.enregistrer_trajet(p_id uuid, p_lon double precision, p_lat double precision, p_km numeric, p_minutes integer)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.evenements set lieu_lon = p_lon, lieu_lat = p_lat, trajet_km = round(p_km, 1), trajet_minutes = p_minutes
  where id = p_id and sorte = 'formation';
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
end $$;

create function public.enregistrer_frais_reels(p_id uuid, p_peages numeric, p_voitures smallint, p_nuitees smallint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.evenements set peages = p_peages, voitures = coalesce(p_voitures, 1), nuitees = coalesce(p_nuitees, 0)
  where id = p_id and sorte = 'formation';
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
end $$;

revoke all on function
  public.regler_taux_km(numeric),
  public.enregistrer_trajet(uuid, double precision, double precision, numeric, integer),
  public.enregistrer_frais_reels(uuid, numeric, smallint, smallint)
from public, anon;
grant execute on function
  public.regler_taux_km(numeric),
  public.enregistrer_trajet(uuid, double precision, double precision, numeric, integer),
  public.enregistrer_frais_reels(uuid, numeric, smallint, smallint)
to authenticated;
