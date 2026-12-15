-- Étape 4 : les frais. Chacun (formateur ou bureau) photographie son ticket et l'envoie au trésorier ;
-- le trésorier (ou un administrateur) rembourse ou refuse, jamais ses propres frais. Les justificatifs
-- sont dans le tiroir privé « justificatifs », rangés par personne.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificatifs', 'justificatifs', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']);

create type public.categorie_frais as enum ('carburant', 'peage', 'repas', 'hebergement', 'transport', 'autre');
create type public.etat_frais as enum ('envoye', 'rembourse', 'refuse');

create table public.frais (
  id uuid primary key default gen_random_uuid(),
  membre uuid not null references public.membres (id),
  montant numeric(10, 2) not null check (montant > 0 and montant <= 5000),
  categorie public.categorie_frais not null,
  le date not null check (le >= date '2020-01-01'),
  evenement uuid references public.evenements (id) on delete set null,
  note text check (char_length(note) <= 500),
  -- « <membre>/<identifiant>/<nom> » dans le tiroir.
  justificatif text not null unique check (justificatif ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]{1,120}$'),
  etat public.etat_frais not null default 'envoye',
  envoye_le timestamptz not null default now(),
  traite_par uuid references public.membres (id),
  traite_le timestamptz,
  rembourse_le date,
  motif_refus text check (char_length(motif_refus) <= 300)
);
comment on table public.frais is 'Les frais avancés par les membres et les formateurs, avec leur justificatif.';
create index frais_membre_idx on public.frais (membre);
create index frais_evenement_idx on public.frais (evenement);
alter table public.frais enable row level security;
revoke all on public.frais from anon, authenticated;
grant select on public.frais to authenticated;
create policy "Chacun voit ses frais, le bureau tous" on public.frais for select to authenticated
  using (membre = (select public.membre_courant_id()) or (select public.est_du_bureau()));
create trigger frais_journal after insert or update or delete on public.frais for each row execute function public.journaliser();

-- Qui traite les frais : le trésorier, ou un administrateur.
create function public.traite_les_frais() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membres m where m.id = public.membre_courant_id() and (m.role = 'tresorier' or m.est_admin))
$$;
revoke all on function public.traite_les_frais() from public, anon;
grant execute on function public.traite_les_frais() to authenticated;

-- Le tiroir : chacun dépose dans son dossier ; il lit les siens, le bureau tous ; on n'efface qu'un fichier sans frais.
create policy "Chacun dépose ses justificatifs" on storage.objects for insert to authenticated
  with check (bucket_id = 'justificatifs' and split_part(name, '/', 1) = (select public.membre_courant_id())::text
              and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]{1,120}$');
create policy "Chacun lit ses justificatifs, le bureau tous" on storage.objects for select to authenticated
  using (bucket_id = 'justificatifs' and (split_part(name, '/', 1) = (select public.membre_courant_id())::text or (select public.est_du_bureau())));
create policy "Chacun efface un justificatif sans frais" on storage.objects for delete to authenticated
  using (bucket_id = 'justificatifs' and split_part(name, '/', 1) = (select public.membre_courant_id())::text
         and not exists (select 1 from public.frais f where f.justificatif = name));

create function public.libelle_frais(p_montant numeric, p_categorie public.categorie_frais) returns text
language sql immutable set search_path = '' as $$
  select replace(to_char(p_montant, 'FM999990.00'), '.', ',') || ' € · ' || case p_categorie
    when 'carburant' then 'Carburant' when 'peage' then 'Péage' when 'repas' then 'Repas'
    when 'hebergement' then 'Hébergement' when 'transport' then 'Transport' else 'Autre' end
$$;

-- Envoyer un frais au trésorier. Le justificatif doit être dans le dossier de la personne, déposé par elle.
create function public.declarer_frais(p_justificatif text, p_montant numeric, p_categorie public.categorie_frais, p_le date,
  p_evenement uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_id uuid;
  v_t record;
begin
  if v_moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  if p_justificatif is null or split_part(p_justificatif, '/', 1) <> v_moi::text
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
  insert into public.frais (membre, montant, categorie, le, evenement, note, justificatif)
  values (v_moi, p_montant, p_categorie, p_le, p_evenement, nullif(btrim(coalesce(p_note, '')), ''), p_justificatif)
  returning id into v_id;
  -- Le trésorier est prévenu ; s'il n'y en a pas (ou si c'est lui qui demande), les administrateurs.
  for v_t in select m.id from public.membres m where m.actif and m.id <> v_moi and (m.role = 'tresorier'
               or (m.est_admin and not exists (select 1 from public.membres t where t.actif and t.role = 'tresorier' and t.id <> v_moi))) loop
    perform public.notifier(v_t.id, 'frais', public.prenom_acteur() || ' demande un remboursement',
      public.libelle_frais(p_montant, p_categorie), '/frais/' || v_id);
  end loop;
  return v_id;
end $$;

-- Retirer un frais pas encore traité (erreur, doublon). Renvoie le justificatif, à effacer du tiroir.
create function public.annuler_frais(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_justificatif text;
begin
  delete from public.frais where id = p_id and membre = public.membre_courant_id() and etat = 'envoye'
  returning justificatif into v_justificatif;
  if v_justificatif is null then
    raise exception 'Frais introuvable ou déjà traité' using errcode = 'P0002';
  end if;
  return v_justificatif;
end $$;

create function public.exiger_traitement_frais(p_id uuid) returns public.frais
language plpgsql security definer set search_path = '' as $$
declare
  v_f public.frais;
begin
  if not public.traite_les_frais() then
    raise exception 'Réservé au trésorier' using errcode = '42501';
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
revoke all on function public.exiger_traitement_frais(uuid) from public, anon, authenticated;

create function public.rembourser_frais(p_id uuid, p_le date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_f public.frais;
begin
  v_f := public.exiger_traitement_frais(p_id);
  update public.frais set etat = 'rembourse', traite_par = public.membre_courant_id(), traite_le = now(),
    rembourse_le = coalesce(p_le, (now() at time zone 'Europe/Paris')::date), motif_refus = null
  where id = p_id;
  perform public.notifier(v_f.membre, 'frais', 'Tes frais sont remboursés', public.libelle_frais(v_f.montant, v_f.categorie), '/frais/' || p_id);
end $$;

create function public.refuser_frais(p_id uuid, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_f public.frais;
begin
  if char_length(btrim(coalesce(p_motif, ''))) = 0 then
    raise exception 'Le motif est obligatoire' using errcode = '22023';
  end if;
  v_f := public.exiger_traitement_frais(p_id);
  update public.frais set etat = 'refuse', traite_par = public.membre_courant_id(), traite_le = now(), rembourse_le = null,
    motif_refus = btrim(p_motif)
  where id = p_id;
  perform public.notifier(v_f.membre, 'frais', 'Frais non remboursé', public.libelle_frais(v_f.montant, v_f.categorie) || ' · ' || btrim(p_motif), '/frais/' || p_id);
end $$;

-- « Annuler » après un remboursement ou un refus noté par erreur : le frais redevient à traiter.
create function public.rouvrir_frais(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_traitement_frais(p_id);
  update public.frais set etat = 'envoye', traite_par = null, traite_le = null, rembourse_le = null, motif_refus = null where id = p_id;
end $$;

revoke all on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text), public.annuler_frais(uuid),
  public.rembourser_frais(uuid, date), public.refuser_frais(uuid, text), public.rouvrir_frais(uuid) from public, anon;
grant execute on function public.declarer_frais(text, numeric, public.categorie_frais, date, uuid, text), public.annuler_frais(uuid),
  public.rembourser_frais(uuid, date), public.refuser_frais(uuid, text), public.rouvrir_frais(uuid) to authenticated;
