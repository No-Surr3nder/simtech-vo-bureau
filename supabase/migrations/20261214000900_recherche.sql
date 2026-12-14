-- Étape 2 : la recherche. Une seule fonction, qui cherche avec les droits de la personne
-- (security invoker) : chacun ne trouve que ce qu'il a déjà le droit de voir.
-- Sans accents ni majuscules ; tous les mots tapés doivent se trouver.

create extension if not exists unaccent with schema extensions;

create function public.sans_accent(p_texte text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_texte, '')))
$$;

create function public.rechercher(p_q text) returns table (
  sorte text, id uuid, titre text, extrait text, lien text, le timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with mots as (
    select coalesce(array_agg('%' || m || '%'), '{}') as motifs
    from (
      select regexp_replace(m, '[%_\\]', '', 'g') as m
      from regexp_split_to_table(public.sans_accent(left(btrim(p_q), 80)), '\s+') as m
      limit 6
    ) as t
    where char_length(m) >= 2
  )
  (select 'tache', t.id, t.titre, t.note, '/taches/' || t.id, coalesce(t.echeance::timestamptz, t.maj_le)
   from public.taches t, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(t.titre || ' ' || coalesce(t.note, '')) like all (mots.motifs)
   order by (t.etat = 'fini'), t.maj_le desc limit 6)
  union all
  (select 'evenement', e.id, e.titre, e.lieu, '/agenda/' || e.id, e.jour::timestamptz
   from public.evenements e, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(e.titre || ' ' || coalesce(e.lieu, '') || ' ' || coalesce(e.note, '')) like all (mots.motifs)
   order by (e.annule_le is not null), abs(e.jour - current_date) limit 6)
  union all
  (select 'message', m.id, f.titre, m.texte, '/messages/' || f.id, m.cree_le
   from public.messages m join public.fils f on f.id = m.fil, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(m.texte) like all (mots.motifs)
   order by m.cree_le desc limit 6)
  union all
  (select 'discussion', f.id, f.titre, null, '/messages/' || f.id, f.dernier_message_le
   from public.fils f, mots
   where cardinality(mots.motifs) > 0 and public.sans_accent(f.titre) like all (mots.motifs)
   order by f.dernier_message_le desc limit 4)
  union all
  (select 'membre', mb.id, mb.prenom || ' ' || mb.nom, null, '/membres', mb.maj_le
   from public.membres mb, mots
   where cardinality(mots.motifs) > 0 and mb.actif and public.sans_accent(mb.prenom || ' ' || mb.nom) like all (mots.motifs)
   order by mb.prenom limit 4)
$$;

revoke all on function public.rechercher(text) from public, anon;
grant execute on function public.rechercher(text) to authenticated;
