-- Les prénoms des personnes de mes discussions : un formateur doit savoir qui lui écrit,
-- sans pour autant lire la fiche des membres (adresse, rôle). Rien d'autre ne sort.
create function public.prenoms_de_mes_fils() returns table (id uuid, prenom text)
language sql stable security definer set search_path = '' as $$
  select distinct m.id, m.prenom
  from public.membres m
  where public.est_du_bureau()
     or m.id = public.membre_courant_id()
     or exists (
       select 1 from public.fils_membres a join public.fils_membres b on b.fil = a.fil
       where a.membre = public.membre_courant_id() and b.membre = m.id
     )
$$;
revoke all on function public.prenoms_de_mes_fils() from public, anon;
grant execute on function public.prenoms_de_mes_fils() to authenticated;
