-- Une notification regroupée (plusieurs messages d'une même discussion) repart sur le téléphone
-- quand elle change : le téléphone remplace l'ancienne au lieu d'en empiler une nouvelle.
-- Et la cloche se met à jour en direct.
create or replace function public.notifier(p_membre uuid, p_categorie public.categorie_notification, p_titre text, p_texte text, p_lien text, p_regroupement text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_membre is null or p_membre = public.membre_courant_id()
     or not exists (select 1 from public.membres where id = p_membre and actif) then
    return;
  end if;
  if p_regroupement is not null then
    update public.notifications
    set titre = left(p_titre, 160), texte = left(p_texte, 300), nombre = nombre + 1, maj_le = now(), pousse_le = null
    where membre = p_membre and regroupement = p_regroupement and lu_le is null;
    if found then
      return;
    end if;
  end if;
  insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
  values (p_membre, p_categorie, left(p_titre, 160), left(p_texte, 300), p_lien, p_regroupement);
end $$;
revoke all on function public.notifier(uuid, public.categorie_notification, text, text, text, text) from public, anon, authenticated;

-- La file d'envoi regarde la dernière mise à jour, pas la création, et dit le regroupement
-- (le téléphone remplace la notification du même regroupement).
drop function public.notifications_a_pousser();
create function public.notifications_a_pousser() returns table (
  notification uuid, titre text, texte text, lien text, nombre integer, regroupement text, endpoint text, p256dh text, auth text, calme boolean
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.titre, n.texte, n.lien, n.nombre, n.regroupement, a.endpoint, a.p256dh, a.auth,
    coalesce(p.heures_calmes, true) and (
      extract(hour from now() at time zone 'Europe/Paris') >= 21
      or extract(hour from now() at time zone 'Europe/Paris') < 7
      or extract(isodow from now() at time zone 'Europe/Paris') = 7
    )
  from public.notifications n
  join public.abonnements_push a on a.membre = n.membre
  left join public.preferences_notifications p on p.membre = n.membre
  where n.pousse_le is null and n.lu_le is null and n.maj_le > now() - interval '6 hours'
    and coalesce((p.telephone ->> n.categorie::text)::boolean, true)
  limit 200
$$;
revoke all on function public.notifications_a_pousser() from public, anon, authenticated;
grant execute on function public.notifications_a_pousser() to service_role;

alter publication supabase_realtime add table public.notifications;
