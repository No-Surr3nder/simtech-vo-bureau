-- Correctif : le contrôle d'équilibre lit l'identifiant de l'écriture selon la table (un CASE lisait
-- un champ absent de l'autre table).
create or replace function public.verifier_equilibre() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_n integer;
  v_d numeric;
  v_c numeric;
begin
  if tg_table_name = 'ecritures' then
    v_id := new.id;
  else
    v_id := new.ecriture;
  end if;
  select count(*), coalesce(sum(debit), 0), coalesce(sum(credit), 0) into v_n, v_d, v_c
  from public.lignes_ecriture where ecriture = v_id;
  if v_n < 2 or v_d <> v_c or v_d = 0 then
    raise exception 'Écriture déséquilibrée (débit %, crédit %)', v_d, v_c using errcode = 'BT011';
  end if;
  return null;
end $$;
revoke all on function public.verifier_equilibre() from public, anon, authenticated;
