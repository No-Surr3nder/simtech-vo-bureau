-- Un rappel par objet ET par jour : une réunion déplacée au lendemain d'un rappel déjà envoyé
-- doit avoir son rappel la veille de sa nouvelle date.
create or replace function public.generer_rappels() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_demain date := (now() at time zone 'Europe/Paris')::date + 1;
  v_nombre integer := 0;
  v_e record;
  v_t record;
  v_m record;
  v_cle text;
begin
  for v_e in select id, titre, heure_debut from public.evenements
             where jour = v_demain and sorte <> 'absence' and annule_le is null loop
    v_cle := 'rappel:' || v_e.id || ':' || v_demain;
    for v_m in select m.id from public.membres m where m.actif and m.role <> 'formateur'
               and not exists (select 1 from public.presences p where p.evenement = v_e.id and p.membre = m.id and not p.vient) loop
      if not exists (select 1 from public.notifications where membre = v_m.id and regroupement = v_cle) then
        insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
        values (v_m.id, 'agenda', 'Demain : ' || v_e.titre, coalesce('À ' || to_char(v_e.heure_debut, 'HH24"h"MI'), 'Toute la journée'), '/agenda/' || v_e.id, v_cle);
        v_nombre := v_nombre + 1;
      end if;
    end loop;
  end loop;
  for v_t in select id, titre, responsable from public.taches where echeance = v_demain and etat <> 'fini' and responsable is not null loop
    v_cle := 'rappel:' || v_t.id || ':' || v_demain;
    if not exists (select 1 from public.notifications where membre = v_t.responsable and regroupement = v_cle) then
      insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
      values (v_t.responsable, 'taches', 'À faire pour demain', v_t.titre, '/taches/' || v_t.id, v_cle);
      v_nombre := v_nombre + 1;
    end if;
  end loop;
  return v_nombre;
end $$;

revoke all on function public.generer_rappels() from public, anon, authenticated;
grant execute on function public.generer_rappels() to service_role;
