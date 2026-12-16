-- L'assistant peut lire la banque (Qonto, lecture seule) si un administrateur l'active : réglage
-- « banque » dans « assistant », coupé au départ. Rien de la banque n'est gardé dans la base :
-- l'outil relit Qonto à chaque question, côté serveur, pour un membre du bureau seulement.

create or replace function public.assistant_etat() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_reglage jsonb;
  v_depense numeric;
  v_jour integer;
  v_actif boolean;
  v_plafond numeric;
begin
  if v_moi is null then
    raise exception 'Réservé aux membres' using errcode = '42501';
  end if;
  select valeur into v_reglage from public.reglages where cle = 'assistant';
  v_actif := coalesce((v_reglage ->> 'actif')::boolean, true);
  v_plafond := coalesce((v_reglage ->> 'plafond_usd')::numeric, 20);
  select coalesce(sum(cout_micro_usd), 0) / 1000000.0 into v_depense
  from public.assistant_usages where le >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  select count(*) into v_jour from public.assistant_usages where membre = v_moi and le > now() - interval '24 hours';
  return jsonb_build_object(
    'actif', v_actif, 'plafond_usd', v_plafond, 'depense_usd', round(v_depense, 2), 'questions_24h', v_jour,
    'banque', coalesce((v_reglage ->> 'banque')::boolean, false),
    'possible', v_actif and v_depense < v_plafond and v_jour < 60,
    'raison', case when not v_actif then 'arrete' when v_depense >= v_plafond then 'plafond' when v_jour >= 60 then 'jour' end
  );
end $$;

-- Marche/arrêt, plafond et banque : un administrateur. Les autres clés du réglage sont gardées ;
-- sans p_banque (appel de l'ancienne version de l'écran), la banque garde son état.
drop function public.regler_assistant(boolean, numeric);
create function public.regler_assistant(p_actif boolean, p_plafond_usd numeric, p_banque boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  if p_plafond_usd is null or p_plafond_usd < 0 or p_plafond_usd > 500 then
    raise exception 'Plafond entre 0 et 500 $' using errcode = '22023';
  end if;
  insert into public.reglages (cle, valeur)
  values ('assistant', jsonb_build_object('actif', coalesce(p_actif, true), 'plafond_usd', round(p_plafond_usd, 2))
    || case when p_banque is null then '{}'::jsonb else jsonb_build_object('banque', p_banque) end)
  on conflict (cle) do update set valeur = public.reglages.valeur || excluded.valeur;
end $$;

revoke all on function public.regler_assistant(boolean, numeric, boolean) from public, anon;
grant execute on function public.regler_assistant(boolean, numeric, boolean) to authenticated;
