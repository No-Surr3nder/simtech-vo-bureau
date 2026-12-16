-- L'assistant IA, étape 1 : il répond aux questions avec les droits de la personne (sa connexion),
-- sans rien écrire. La base ne garde que des nombres (jetons, coût), jamais la question ni la
-- réponse. Un plafond mensuel (réglage, administrateur) et une limite par personne et par jour
-- tiennent la dépense.

create table public.assistant_usages (
  id uuid primary key default gen_random_uuid(),
  membre uuid not null references public.membres (id) on delete cascade,
  le timestamptz not null default now(),
  entree integer not null check (entree >= 0),
  sortie integer not null check (sortie >= 0),
  cache_lu integer not null default 0 check (cache_lu >= 0),
  cache_ecrit integer not null default 0 check (cache_ecrit >= 0),
  cout_micro_usd bigint not null check (cout_micro_usd between 0 and 5000000)
);
comment on table public.assistant_usages is 'Ce que coûte chaque question à l''assistant : des nombres seulement (ni question, ni réponse). Pas de journal : rien de métier.';
create index assistant_usages_le_idx on public.assistant_usages (le);
create index assistant_usages_membre_idx on public.assistant_usages (membre, le);

alter table public.assistant_usages enable row level security;
revoke all on public.assistant_usages from anon, authenticated;
grant select on public.assistant_usages to authenticated;
create policy "Chacun voit ses questions, un administrateur toutes" on public.assistant_usages for select to authenticated
  using (membre = (select public.membre_courant_id()) or (select public.est_admin()));

insert into public.reglages (cle, valeur) values ('assistant', '{"actif": true, "plafond_usd": 20}') on conflict (cle) do nothing;

-- Par personne et par jour : de quoi travailler, pas de quoi vider le plafond en une soirée.
create function public.assistant_etat() returns jsonb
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
    'possible', v_actif and v_depense < v_plafond and v_jour < 60,
    'raison', case when not v_actif then 'arrete' when v_depense >= v_plafond then 'plafond' when v_jour >= 60 then 'jour' end
  );
end $$;

create function public.noter_assistant(p_entree integer, p_sortie integer, p_cache_lu integer, p_cache_ecrit integer, p_cout_micro_usd bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
begin
  if v_moi is null then
    raise exception 'Réservé aux membres' using errcode = '42501';
  end if;
  insert into public.assistant_usages (membre, entree, sortie, cache_lu, cache_ecrit, cout_micro_usd)
  values (v_moi, greatest(p_entree, 0), greatest(p_sortie, 0), greatest(coalesce(p_cache_lu, 0), 0), greatest(coalesce(p_cache_ecrit, 0), 0),
          least(greatest(p_cout_micro_usd, 0), 5000000));
end $$;

-- Marche/arrêt et plafond mensuel : un administrateur.
create function public.regler_assistant(p_actif boolean, p_plafond_usd numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  if p_plafond_usd is null or p_plafond_usd < 0 or p_plafond_usd > 500 then
    raise exception 'Plafond entre 0 et 500 $' using errcode = '22023';
  end if;
  insert into public.reglages (cle, valeur) values ('assistant', jsonb_build_object('actif', p_actif, 'plafond_usd', round(p_plafond_usd, 2)))
  on conflict (cle) do update set valeur = excluded.valeur;
end $$;

revoke all on function public.assistant_etat(), public.noter_assistant(integer, integer, integer, integer, bigint), public.regler_assistant(boolean, numeric) from public, anon;
grant execute on function public.assistant_etat(), public.noter_assistant(integer, integer, integer, integer, bigint), public.regler_assistant(boolean, numeric) to authenticated;
