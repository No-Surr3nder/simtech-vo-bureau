-- Les notifications de frais (une demande de remboursement pour le trésorier, la réponse pour son auteur),
-- avec leur interrupteur dans les réglages.
alter type public.categorie_notification add value if not exists 'frais';

create or replace function public.regler_notifications(p_telephone jsonb, p_heures_calmes boolean) returns void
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
    'messages', coalesce((p_telephone ->> 'messages')::boolean, true),
    'dossiers', coalesce((p_telephone ->> 'dossiers')::boolean, true),
    'courrier', coalesce((p_telephone ->> 'courrier')::boolean, true),
    'frais', coalesce((p_telephone ->> 'frais')::boolean, true)), coalesce(p_heures_calmes, true))
  on conflict (membre) do update set telephone = excluded.telephone, heures_calmes = excluded.heures_calmes, maj_le = now();
end $$;
