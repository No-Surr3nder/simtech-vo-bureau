-- Le registre des pièces : pour contrôler la numérotation (continue, sans trou), le bureau lit le dernier numéro
-- donné dans chaque série (D, F, A) d'une année. Les compteurs eux-mêmes restent fermés.
create function public.numeros_de_l_annee(p_annee integer) returns table (serie text, dernier integer)
language sql stable security definer set search_path = '' as $$
  select n.serie, n.dernier from public.numeros n where n.annee = p_annee and public.est_du_bureau() order by n.serie
$$;
revoke all on function public.numeros_de_l_annee(integer) from public, anon;
grant execute on function public.numeros_de_l_annee(integer) to authenticated;
