-- Les frais laissés à l'asso (« don à l'asso ») : le membre renonce au remboursement, à l'envoi ou plus tard.
-- En compta, la dette envers lui (467) est soldée par un don (75412, abandons de frais par les bénévoles),
-- lettrée avec le frais. Si le trésorier remet le frais en attente, le don est contre-passé.
-- Aucun reçu fiscal n'est fait ici.

insert into public.comptes (numero, libelle) values ('75412', 'Abandons de frais par les bénévoles') on conflict (numero) do nothing;

alter table public.ecritures drop constraint ecritures_source_check;
alter table public.ecritures add constraint ecritures_source_check check (source in (
  'facture', 'avoir', 'paiement', 'frais', 'remboursement', 'don', 'depense', 'reglement', 'manuelle', 'a_nouveau', 'contrepassation'));

-- Le don : la dette envers le membre devient un don, à la date où il y renonce (ou du ticket, s'il le dit à l'envoi).
create function public.ecrire_don(p_frais uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_libelle text;
  v_id uuid;
begin
  select r.*, m.prenom || ' ' || m.nom as qui into v_r from public.frais r join public.membres m on m.id = r.membre where r.id = p_frais;
  if not found or v_r.etat is distinct from 'don'
     or exists (select 1 from public.ecritures where source = 'don' and source_id = p_frais and annulee_par is null) then
    return null;
  end if;
  v_libelle := 'Don de frais · ' || v_r.qui || ' · ' || public.libelle_frais(v_r.montant, v_r.categorie);
  v_id := public.passer_ecriture('OD', coalesce((v_r.traite_le at time zone 'Europe/Paris')::date, v_r.le), v_libelle, null, v_r.le, 'don', p_frais,
    jsonb_build_array(
      jsonb_build_object('compte', '467', 'debit', v_r.montant, 'tiers', v_r.membre, 'tiers_libelle', v_r.qui, 'libelle', v_libelle),
      jsonb_build_object('compte', '75412', 'credit', v_r.montant, 'libelle', v_libelle)));
  perform public.lettrer(array[public.ligne_compte('frais', p_frais, '467'), public.ligne_compte('don', p_frais, '467')]);
  return v_id;
end $$;

create or replace function public.compta_frais() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.ecrire_frais(new.id);
    perform public.ecrire_don(new.id);
    return null;
  end if;
  if tg_op = 'DELETE' then
    perform public.contrepasser_vivante('frais', old.id, 'Frais retiré · ' || public.libelle_frais(old.montant, old.categorie));
    return null;
  end if;
  if old.etat = 'rembourse' and new.etat is distinct from 'rembourse' then
    perform public.contrepasser_vivante('remboursement', new.id, 'Remboursement annulé · ' || public.libelle_frais(old.montant, old.categorie));
  end if;
  if old.etat = 'don' and new.etat is distinct from 'don' then
    perform public.contrepasser_vivante('don', new.id, 'Don annulé · ' || public.libelle_frais(old.montant, old.categorie));
  end if;
  if new.etat = 'refuse' and old.etat is distinct from 'refuse' then
    perform public.contrepasser_vivante('frais', new.id, 'Frais refusé · ' || public.libelle_frais(old.montant, old.categorie));
  elsif old.etat = 'refuse' and new.etat is distinct from 'refuse' then
    perform public.ecrire_frais(new.id);
  end if;
  if new.etat = 'rembourse' and old.etat is distinct from 'rembourse' then
    perform public.ecrire_frais(new.id);
    perform public.ecrire_remboursement(new.id);
  end if;
  if new.etat = 'don' and old.etat is distinct from 'don' then
    perform public.ecrire_frais(new.id);
    perform public.ecrire_don(new.id);
  end if;
  return null;
end $$;

-- Le membre laisse un de ses frais en attente à l'asso ; le trésorier est prévenu (il peut le remettre en attente).
create function public.donner_frais(p_id uuid) returns void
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
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier'
               or (m.est_admin and not exists (select 1 from public.membres t where t.actif and t.role = 'tresorier' and t.id <> v_moi))) loop
    perform public.notifier(v_t.id, 'frais', public.prenom_acteur() || ' laisse un frais à l''asso',
      public.libelle_frais(v_f.montant, v_f.categorie) || ' · don, sans remboursement', '/frais/' || p_id);
  end loop;
end $$;

-- Déclarer un frais : avec son justificatif ou la raison de son absence ; en don si le membre ne demande rien.
drop function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text, text);
create function public.declarer_frais(p_justificatif text, p_montant numeric, p_categorie public.categorie_frais, p_le date,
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
  -- Le trésorier est prévenu ; s'il n'y en a pas (ou si c'est lui qui demande), les administrateurs.
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier'
               or (m.est_admin and not exists (select 1 from public.membres t where t.actif and t.role = 'tresorier' and t.id <> v_moi))) loop
    perform public.notifier(v_t.id, 'frais',
      public.prenom_acteur() || case when coalesce(p_don, false) then ' laisse un frais à l''asso' else ' demande un remboursement' end,
      public.libelle_frais(p_montant, p_categorie) || case when p_justificatif is null then ' · sans justificatif' else '' end
        || case when coalesce(p_don, false) then ' · don, sans remboursement' else '' end,
      '/frais/' || v_id);
  end loop;
  return v_id;
end $$;

revoke all on function public.ecrire_don(uuid), public.compta_frais() from public, anon, authenticated;
revoke all on function public.donner_frais(uuid) from public, anon;
grant execute on function public.donner_frais(uuid) to authenticated;
revoke all on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text, text, boolean) from public, anon;
grant execute on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text, text, boolean) to authenticated;
