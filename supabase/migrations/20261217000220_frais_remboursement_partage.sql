-- Les remboursements se partagent : le trésorier et les administrateurs remboursent déjà ; tous sont
-- maintenant prévenus d'un frais envoyé ou laissé à l'asso (pas seulement le trésorier).

-- Le membre laisse un de ses frais en attente à l'asso ; ceux qui remboursent sont prévenus (ils peuvent le remettre en attente).
create or replace function public.donner_frais(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_f public.frais;
  v_t record;
begin
  update public.frais set etat = 'don', traite_par = v_moi, traite_le = now()
  where id = p_id and membre = v_moi and etat = 'envoye'
  returning * into v_f;
  if v_f.id is null then
    raise exception 'Frais introuvable ou déjà traité' using errcode = 'P0002';
  end if;
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier' or m.est_admin) loop
    perform public.notifier(v_t.id, 'frais', public.prenom_acteur() || ' laisse un frais à l''asso',
      public.libelle_frais(v_f.montant, v_f.categorie) || ' · don, sans remboursement', '/frais/' || p_id);
  end loop;
end $$;

-- Déclarer un frais : avec son justificatif ou la raison de son absence ; en don si le membre ne demande rien.
create or replace function public.declarer_frais(p_justificatif text, p_montant numeric, p_categorie public.categorie_frais, p_le date,
                                      p_evenement uuid, p_note text, p_sans_justificatif text default null, p_don boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
  v_t record;
  v_sans text := nullif(btrim(coalesce(p_sans_justificatif, '')), '');
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  if p_justificatif is null then
    if v_sans is null or char_length(v_sans) < 3 then
      raise exception 'Dis pourquoi il n''y a pas de justificatif' using errcode = 'BT020';
    end if;
  elsif split_part(p_justificatif, '/', 1) <> v_moi::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'justificatifs' and o.name = p_justificatif and o.owner_id = auth.uid()::text) then
    raise exception 'Justificatif introuvable' using errcode = 'P0002';
  end if;
  if p_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Date à venir' using errcode = '22023';
  end if;
  -- Une session : celle de son équipe (ou n'importe quelle formation, pour le bureau).
  if p_evenement is not null and not exists (
      select 1 from public.evenements e where e.id = p_evenement and e.sorte = 'formation'
        and (public.est_du_bureau() or exists (select 1 from public.equipes q where q.evenement = e.id and q.membre = v_moi))) then
    raise exception 'Session introuvable' using errcode = 'P0002';
  end if;
  insert into public.frais (membre, montant, categorie, le, evenement, note, justificatif, sans_justificatif, etat)
  values (v_moi, p_montant, p_categorie, p_le, p_evenement, nullif(btrim(coalesce(p_note, '')), ''), p_justificatif,
          case when p_justificatif is null then left(v_sans, 300) end,
          case when coalesce(p_don, false) then 'don'::public.etat_frais else 'envoye'::public.etat_frais end)
  returning id into v_id;
  -- Tous ceux qui remboursent sont prévenus : le trésorier et les administrateurs (jamais soi-même).
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier' or m.est_admin) loop
    perform public.notifier(v_t.id, 'frais',
      public.prenom_acteur() || case when coalesce(p_don, false) then ' laisse un frais à l''asso' else ' demande un remboursement' end,
      public.libelle_frais(p_montant, p_categorie) || case when p_justificatif is null then ' · sans justificatif' else '' end
        || case when coalesce(p_don, false) then ' · don, sans remboursement' else '' end,
      '/frais/' || v_id);
  end loop;
  return v_id;
end $$;

create or replace function public.exiger_traitement_frais(p_id uuid) returns public.frais
language plpgsql security definer set search_path = '' as $$
declare
  v_f public.frais;
begin
  if not public.traite_les_frais() then
    raise exception 'Réservé au trésorier et aux administrateurs' using errcode = '42501';
  end if;
  select * into v_f from public.frais where id = p_id for update;
  if not found then
    raise exception 'Frais introuvable' using errcode = 'P0002';
  end if;
  if v_f.membre = public.membre_courant_id() then
    raise exception 'Ses propres frais se font rembourser par un autre' using errcode = '42501';
  end if;
  return v_f;
end $$;
