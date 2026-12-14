-- Le lieu de la formation se tape dans le devis : l'IGN trouve l'adresse, calcule la route depuis
-- le départ voté, et le devis prend tout seul le forfait de déplacement de la bonne zone.
-- Changer le lieu change le devis : l'avis déjà donné est retiré, comme pour toute modification.

alter table public.devis
  add column lieu text check (lieu is null or char_length(lieu) between 1 and 300),
  add column lieu_lon double precision check (lieu_lon is null or lieu_lon between -180 and 180),
  add column lieu_lat double precision check (lieu_lat is null or lieu_lat between -90 and 90),
  add column trajet_km numeric(7, 1) check (trajet_km is null or trajet_km >= 0),
  add column trajet_minutes integer check (trajet_minutes is null or trajet_minutes >= 0),
  add constraint devis_lieu_point check ((lieu_lon is null) = (lieu_lat is null)),
  add constraint devis_trajet check (trajet_km is null or lieu_lon is not null);
comment on column public.devis.trajet_km is 'Distance par la route depuis le départ des réglages, aller, calculée par l''IGN.';

create function public.enregistrer_lieu_devis(
  p_id uuid, p_lieu text, p_lon double precision, p_lat double precision, p_km numeric, p_minutes integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_lieu text := nullif(btrim(coalesce(p_lieu, '')), '');
begin
  perform public.exiger_auteur_devis(p_id);
  if (p_lon is null) <> (p_lat is null) or (p_km is not null and p_lon is null) then
    raise exception 'Point ou trajet incomplet' using errcode = '22023';
  end if;
  update public.devis set
    lieu = v_lieu,
    lieu_lon = case when v_lieu is null then null else p_lon end,
    lieu_lat = case when v_lieu is null then null else p_lat end,
    trajet_km = case when v_lieu is null then null else round(p_km, 1) end,
    trajet_minutes = case when v_lieu is null then null else p_minutes end,
    statut = 'brouillon', avis1_par = null, avis1_le = null
  where id = p_id
    and (lieu, lieu_lon, lieu_lat, trajet_km, trajet_minutes) is distinct from
        (v_lieu, p_lon, p_lat, round(p_km, 1), p_minutes);
end $$;
revoke all on function public.enregistrer_lieu_devis(uuid, text, double precision, double precision, numeric, integer) from public, anon;
grant execute on function public.enregistrer_lieu_devis(uuid, text, double precision, double precision, numeric, integer) to authenticated;
