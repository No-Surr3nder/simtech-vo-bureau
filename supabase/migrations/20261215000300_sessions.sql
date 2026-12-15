-- Étape 4 : les sessions de formation. Une formation (agenda) a son équipe : un responsable sur
-- place et des formateurs (membres du bureau ou formateurs invités), le nombre de stagiaires et des
-- consignes pour l'équipe. Un formateur voit ses sessions par une fonction qui ne rend que ce dont
-- il a besoin : jamais le dossier, les frais, la note interne ; du client, seulement son nom.

alter table public.evenements
  add column stagiaires smallint check (stagiaires is null or stagiaires between 1 and 500),
  add column consignes text check (consignes is null or char_length(consignes) <= 2000);
comment on column public.evenements.consignes is 'Formation : ce que l''équipe doit savoir (rendez-vous, tenue, matériel). Vu des formateurs de la session.';

create table public.equipes (
  evenement uuid not null references public.evenements (id) on delete cascade,
  membre uuid not null references public.membres (id) on delete cascade,
  responsable boolean not null default false,
  ajoute_par uuid references public.membres (id),
  ajoute_le timestamptz not null default now(),
  primary key (evenement, membre)
);
comment on table public.equipes is 'L''équipe d''une formation : un responsable sur place au plus, et les formateurs.';
create unique index equipes_un_responsable on public.equipes (evenement) where responsable;
create index equipes_membre_idx on public.equipes (membre);
alter table public.equipes enable row level security;
revoke all on public.equipes from anon, authenticated;
grant select on public.equipes to authenticated;
create policy "Le bureau voit les équipes" on public.equipes for select to authenticated using ((select public.est_du_bureau()));
create trigger equipes_journal after insert or update or delete on public.equipes for each row execute function public.journaliser();

-- Où mène une notification de session : la fiche de session pour un formateur, l'agenda pour le bureau.
create function public.lien_session(p_membre uuid, p_evenement uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when (select role from public.membres where id = p_membre) = 'formateur' then '/sessions/' else '/agenda/' end || p_evenement
$$;
revoke all on function public.lien_session(uuid, uuid) from public, anon, authenticated;

-- Composer l'équipe (le bureau) : ajouter quelqu'un, ou le nommer responsable sur place.
create function public.composer_equipe(p_evenement uuid, p_membre uuid, p_responsable boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_e record;
  v_nouveau boolean;
begin
  perform public.exiger_bureau();
  select id, titre, jour, annule_le into v_e from public.evenements where id = p_evenement and sorte = 'formation';
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.membres where id = p_membre and actif) then
    raise exception 'Une équipe se compose de membres qui ont accès au Bureau' using errcode = '22023';
  end if;
  if coalesce(p_responsable, false) then
    update public.equipes set responsable = false where evenement = p_evenement and responsable and membre <> p_membre;
  end if;
  v_nouveau := not exists (select 1 from public.equipes where evenement = p_evenement and membre = p_membre);
  insert into public.equipes (evenement, membre, responsable, ajoute_par)
  values (p_evenement, p_membre, coalesce(p_responsable, false), public.membre_courant_id())
  on conflict (evenement, membre) do update set responsable = excluded.responsable;
  if v_nouveau and v_e.annule_le is null then
    perform public.notifier(p_membre, 'agenda', 'Tu es dans l''équipe : ' || v_e.titre,
      to_char(v_e.jour, 'DD/MM/YYYY'), public.lien_session(p_membre, p_evenement), 'equipe:' || p_evenement);
  end if;
end $$;

create function public.retirer_de_l_equipe(p_evenement uuid, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_titre text;
begin
  perform public.exiger_bureau();
  select titre into v_titre from public.evenements where id = p_evenement and sorte = 'formation';
  delete from public.equipes where evenement = p_evenement and membre = p_membre;
  if found then
    perform public.notifier(p_membre, 'agenda', 'Tu n''es plus dans l''équipe', v_titre, '/', 'equipe:' || p_evenement);
  end if;
end $$;

-- Les stagiaires et les consignes de la session.
create function public.regler_session(p_evenement uuid, p_stagiaires smallint, p_consignes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_bureau();
  update public.evenements set stagiaires = p_stagiaires, consignes = nullif(btrim(coalesce(p_consignes, '')), '')
  where id = p_evenement and sorte = 'formation';
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
end $$;

-- Mes sessions (formateur ou membre du bureau dans l'équipe) : ce que l'équipe a besoin de savoir, rien d'autre.
create function public.mes_sessions() returns table (
  id uuid, titre text, jour date, jour_fin date, heure_debut time, heure_fin time, lieu text, lieu_lon double precision, lieu_lat double precision,
  a_confirmer boolean, annule boolean, stagiaires smallint, consignes text, client text, equipe jsonb, responsable boolean
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.titre, e.jour, e.jour_fin, e.heure_debut, e.heure_fin, e.lieu, e.lieu_lon, e.lieu_lat, e.a_confirmer, e.annule_le is not null,
         e.stagiaires, e.consignes,
         (select c.nom from public.dossiers d join public.clients c on c.id = d.client where d.id = e.dossier),
         (select coalesce(jsonb_agg(jsonb_build_object('id', q.membre, 'prenom', m.prenom, 'responsable', q.responsable) order by q.responsable desc, m.prenom), '[]')
          from public.equipes q join public.membres m on m.id = q.membre where q.evenement = e.id),
         moi.responsable
  from public.evenements e
  join public.equipes moi on moi.evenement = e.id and moi.membre = public.membre_courant_id()
  where e.sorte = 'formation'
  order by e.jour, e.heure_debut nulls first
$$;

revoke all on function public.composer_equipe(uuid, uuid, boolean), public.retirer_de_l_equipe(uuid, uuid), public.regler_session(uuid, smallint, text),
  public.mes_sessions() from public, anon;
grant execute on function public.composer_equipe(uuid, uuid, boolean), public.retirer_de_l_equipe(uuid, uuid), public.regler_session(uuid, smallint, text),
  public.mes_sessions() to authenticated;

-- Les rappels de la veille : les formateurs de l'équipe aussi, pour leur session.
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
  for v_e in select id, sorte, titre, heure_debut from public.evenements
             where jour = v_demain and sorte <> 'absence' and annule_le is null loop
    v_cle := 'rappel:' || v_e.id || ':' || v_demain;
    for v_m in select m.id from public.membres m where m.actif and m.role <> 'formateur'
                 and not exists (select 1 from public.presences p where p.evenement = v_e.id and p.membre = m.id and not p.vient)
               union
               select q.membre from public.equipes q join public.membres m on m.id = q.membre and m.actif where q.evenement = v_e.id loop
      if not exists (select 1 from public.notifications where membre = v_m.id and regroupement = v_cle) then
        insert into public.notifications (membre, categorie, titre, texte, lien, regroupement)
        values (v_m.id, 'agenda', 'Demain : ' || v_e.titre, coalesce('À ' || to_char(v_e.heure_debut, 'HH24"h"MI'), 'Toute la journée'),
                case when v_e.sorte = 'formation' then public.lien_session(v_m.id, v_e.id) else '/agenda/' || v_e.id end, v_cle);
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
