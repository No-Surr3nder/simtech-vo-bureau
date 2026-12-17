-- Retirer un frais pas encore traité, avec ou sans justificatif (rend le chemin du justificatif à effacer, ou rien).
create or replace function public.annuler_frais(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_justificatif text;
begin
  delete from public.frais where id = p_id and membre = public.membre_courant_id() and etat = 'envoye'
  returning id, justificatif into v_id, v_justificatif;
  if v_id is null then
    raise exception 'Frais introuvable ou déjà traité' using errcode = 'P0002';
  end if;
  return v_justificatif;
end $$;
