-- Supprimer un dossier ou un client (les essais, les erreurs de saisie). Réservé aux administrateurs.
-- Une seule limite, légale : une pièce numérotée (devis, facture, avoir) se garde 10 ans ; son
-- dossier et son client ne se suppriment donc pas (on clôt le dossier). Le journal garde la trace.

create function public.exiger_sans_piece(p_dossiers uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.devis where dossier = any (p_dossiers) and numero is not null)
     or exists (select 1 from public.factures where dossier = any (p_dossiers) and numero is not null) then
    raise exception 'Une pièce numérotée se garde 10 ans : clos le dossier plutôt' using errcode = 'BT007';
  end if;
end $$;
revoke all on function public.exiger_sans_piece(uuid[]) from public, anon, authenticated;

-- Tout ce qui appartient aux dossiers : pièces en brouillon, tâches, formations à l'agenda, notes.
-- Les mails rangés dedans restent (ils se détachent tout seuls).
create function public.effacer_dossiers(p_dossiers uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  delete from public.factures where dossier = any (p_dossiers);
  delete from public.devis where dossier = any (p_dossiers);
  delete from public.taches where dossier = any (p_dossiers);
  delete from public.evenements where dossier = any (p_dossiers);
  update public.notifications set lu_le = now() where lu_le is null and lien = any (select '/dossiers/' || d from unnest(p_dossiers) as d);
  delete from public.dossiers where id = any (p_dossiers);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.effacer_dossiers(uuid[]) from public, anon, authenticated;

create function public.supprimer_dossier(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_admin() then
    raise exception 'Seul un administrateur supprime' using errcode = '42501';
  end if;
  if not exists (select 1 from public.dossiers where id = p_id) then
    raise exception 'Dossier introuvable' using errcode = 'P0002';
  end if;
  perform public.exiger_sans_piece(array[p_id]);
  perform public.effacer_dossiers(array[p_id]);
end $$;

-- Le client, ses contacts et tous ses dossiers.
create function public.supprimer_client(p_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_dossiers uuid[];
  v_n int;
begin
  if not public.est_admin() then
    raise exception 'Seul un administrateur supprime' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients where id = p_id) then
    raise exception 'Client introuvable' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(id), '{}') into v_dossiers from public.dossiers where client = p_id;
  perform public.exiger_sans_piece(v_dossiers);
  v_n := public.effacer_dossiers(v_dossiers);
  delete from public.clients where id = p_id;
  return v_n;
end $$;

revoke all on function public.supprimer_dossier(uuid), public.supprimer_client(uuid) from public, anon;
grant execute on function public.supprimer_dossier(uuid), public.supprimer_client(uuid) to authenticated;
