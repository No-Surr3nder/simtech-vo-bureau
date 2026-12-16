-- La recherche d'un membre mène à sa fiche (/membres/<id>), plus à la liste ; pour un formateur, qui
-- ne voit que lui-même, à ses réglages. Seule cette ligne de `rechercher` change : on la remplace dans
-- la définition en place, pour ne pas recopier la fonction entière.
do $$
declare
  v_def text := pg_get_functiondef('public.rechercher(text)'::regprocedure);
  v_avant text := $a$'/membres', mb.maj_le$a$;
  v_apres text := $a$case when public.est_du_bureau() then '/membres/' || mb.id else '/reglages' end, mb.maj_le$a$;
begin
  if position(v_avant in v_def) = 0 then
    raise exception 'rechercher : la ligne des membres a changé, migration à revoir';
  end if;
  execute replace(v_def, v_avant, v_apres);
end $$;
