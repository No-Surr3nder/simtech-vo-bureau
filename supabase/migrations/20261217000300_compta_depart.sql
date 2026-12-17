-- Le départ de la compta : une date (le 1er janvier 2026 par défaut, réglable) et le solde de la banque à cette date.
-- Un événement daté d'avant (une avance de 2025, par exemple) entre en compta à la date de départ ; sa vraie date
-- reste celle de la pièce. Le solde de départ est une écriture d'à-nouveau (512 / 110, ou 119 / 512 s'il est
-- négatif), saisie par le trésorier ou un administrateur, et corrigée par contre-passation.

insert into public.reglages (cle, valeur) values ('compta', jsonb_build_object('debut', '2026-01-01')) on conflict (cle) do nothing;

create or replace function public.debut_compta() returns date
language sql stable security definer set search_path = '' as $$
  select coalesce((select (valeur ->> 'debut')::date from public.reglages where cle = 'compta'), date '2026-01-01')
$$;

create or replace function public.exercice_ouvert(p_le date, out annee smallint, out le date)
language plpgsql security definer set search_path = '' as $$
declare
  v_annee smallint;
  v_clos timestamptz;
begin
  le := greatest(p_le, public.debut_compta());
  v_annee := extract(year from le)::smallint;
  loop
    insert into public.exercices (annee, debut, fin) values (v_annee, make_date(v_annee, 1, 1), make_date(v_annee, 12, 31))
    on conflict do nothing;
    select e.clos_le into v_clos from public.exercices e where e.annee = v_annee;
    exit when v_clos is null;
    v_annee := v_annee + 1;
    le := make_date(v_annee, 1, 1);
  end loop;
  annee := v_annee;
end $$;

-- Le solde de la banque au départ de la compta. Le refaire remplace le précédent (contre-passé).
create function public.saisir_solde_depart(p_montant numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_debut date := public.debut_compta();
  v_ex record;
  v_montant numeric := round(coalesce(p_montant, 0), 2);
  v_libelle text;
  v_ancien uuid;
begin
  if not public.traite_les_frais() then
    raise exception 'Réservé au trésorier et aux administrateurs' using errcode = '42501';
  end if;
  if abs(v_montant) > 10000000 then
    raise exception 'Montant hors limites' using errcode = '22023';
  end if;
  select * into v_ex from public.exercice_ouvert(v_debut);
  if v_ex.le <> v_debut then
    raise exception 'L''exercice de départ est clos' using errcode = 'BT013';
  end if;
  select e.id into v_ancien from public.ecritures e
  where e.source = 'a_nouveau' and e.source_id = (select x.id from public.exercices x where x.annee = v_ex.annee) and e.annulee_par is null;
  if v_ancien is not null then
    perform public.contrepasser(v_ancien, v_debut, 'Solde de départ remplacé');
  end if;
  if v_montant = 0 then
    return null;
  end if;
  v_libelle := 'Solde de la banque au ' || to_char(v_debut, 'DD/MM/YYYY');
  return public.passer_ecriture('AN', v_debut, v_libelle, null, v_debut, 'a_nouveau', (select id from public.exercices where annee = v_ex.annee),
    case when v_montant > 0 then jsonb_build_array(
      jsonb_build_object('compte', '512', 'debit', v_montant, 'libelle', v_libelle),
      jsonb_build_object('compte', '110', 'credit', v_montant, 'libelle', v_libelle))
    else jsonb_build_array(
      jsonb_build_object('compte', '119', 'debit', -v_montant, 'libelle', v_libelle),
      jsonb_build_object('compte', '512', 'credit', -v_montant, 'libelle', v_libelle)) end);
end $$;

revoke all on function public.debut_compta(), public.exercice_ouvert(date) from public, anon, authenticated;
revoke all on function public.saisir_solde_depart(numeric) from public, anon;
grant execute on function public.saisir_solde_depart(numeric) to authenticated;
