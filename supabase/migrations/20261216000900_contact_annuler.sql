-- Retirer une fiche (contact d'un client, personne du répertoire) s'annule : « Annuler » plutôt que
-- « Êtes-vous sûr ? ». Le retrait rend la fiche, que « Annuler » remet telle quelle (même identifiant).

drop function public.retirer_contact(uuid);
create function public.retirer_contact(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_fiche jsonb;
begin
  perform public.exiger_bureau();
  delete from public.contacts c where c.id = p_id returning to_jsonb(c) into v_fiche;
  if v_fiche is null then
    raise exception 'Cette fiche n''existe plus' using errcode = 'P0002';
  end if;
  return v_fiche;
end $$;

create function public.restaurer_contact(p_fiche jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.contacts;
begin
  perform public.exiger_bureau();
  v_c := jsonb_populate_record(null::public.contacts, p_fiche);
  if v_c.id is null then
    raise exception 'Fiche inattendue' using errcode = '22023';
  end if;
  -- Le client a pu être supprimé entre-temps : la fiche revient au répertoire, sans client.
  if v_c.client is not null and not exists (select 1 from public.clients where id = v_c.client) then
    v_c.client := null;
  end if;
  v_c.maj_le := now();
  insert into public.contacts select v_c.* on conflict (id) do nothing;
  return v_c.id;
end $$;

revoke all on function public.retirer_contact(uuid), public.restaurer_contact(jsonb) from public, anon;
grant execute on function public.retirer_contact(uuid), public.restaurer_contact(jsonb) to authenticated;
