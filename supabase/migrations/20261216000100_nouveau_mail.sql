-- Écrire un nouveau mail depuis l'appli (contact@ ou ma boîte), avec copie (Cc) et copie cachée (Cci),
-- et la signature de chaque membre.

-- 1. Les copies d'un mail envoyé depuis l'appli (la copie cachée n'est gardée que pour l'envoyeur : elle
--    ne part jamais dans le mail des destinataires).
alter table public.mails
  add column cc text[] not null default '{}' check (cardinality(cc) <= 50),
  add column cci text[] not null default '{}' check (cardinality(cci) <= 50);

-- 2. Les signatures (HTML), par membre, ou par adresse pour un membre pas encore inscrit.
create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  membre uuid unique references public.membres (id) on delete cascade,
  email text unique check (email is null or (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  html text not null check (char_length(html) between 1 and 20000),
  maj_par uuid references public.membres (id),
  maj_le timestamptz not null default now(),
  constraint signatures_qui check (membre is not null or email is not null)
);
comment on table public.signatures is 'La signature de mail de chaque membre (HTML simple, sans script). Par membre, ou par adresse avant son inscription.';
alter table public.signatures enable row level security;
revoke all on public.signatures from anon, authenticated;
grant select on public.signatures to authenticated;
create policy "Le bureau voit les signatures" on public.signatures for select to authenticated using ((select public.est_du_bureau()));
create trigger signatures_journal after insert or update or delete on public.signatures for each row execute function public.journaliser();

-- Une signature sûre : pas de script, pas d'attribut « on… », pas de lien javascript:, pas de cadre ni de formulaire.
create function public.signature_sure(p_html text) returns boolean
language sql immutable set search_path = '' as $$
  select p_html !~* '<\s*(script|iframe|object|embed|form|input|button|link|meta|style|base)\b'
     and p_html !~* '\son[a-z]+\s*='
     and p_html !~* '(javascript|vbscript|data)\s*:(?!image/(png|jpe?g|gif|webp);base64,)'
$$;

-- Ma signature : chacun la sienne ; un administrateur celle d'un autre (ou d'une adresse pas encore inscrite).
-- Une signature vide l'efface.
create function public.enregistrer_signature(p_html text, p_membre uuid default null, p_email text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_membre uuid := coalesce(p_membre, case when p_email is null then v_moi end);
  v_email text := lower(btrim(p_email));
  v_html text := btrim(coalesce(p_html, ''));
begin
  perform public.exiger_bureau();
  if (v_membre is distinct from v_moi or v_email is not null) and not public.est_admin() then
    raise exception 'Seul un administrateur règle la signature d''un autre' using errcode = '42501';
  end if;
  if v_membre is not null and not exists (select 1 from public.membres where id = v_membre) then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;
  if v_html = '' then
    delete from public.signatures where (v_membre is not null and membre = v_membre) or (v_membre is null and email = v_email);
    return;
  end if;
  if char_length(v_html) > 20000 or not public.signature_sure(v_html) then
    raise exception 'Signature refusée : HTML simple seulement, sans script' using errcode = '22023';
  end if;
  if v_membre is not null then
    insert into public.signatures (membre, html, maj_par) values (v_membre, v_html, v_moi)
    on conflict (membre) do update set html = excluded.html, maj_par = excluded.maj_par, maj_le = now();
  else
    insert into public.signatures (email, html, maj_par) values (v_email, v_html, v_moi)
    on conflict (email) do update set html = excluded.html, maj_par = excluded.maj_par, maj_le = now();
  end if;
end $$;

-- La signature de la personne connectée : la sienne, sinon celle de son adresse (pré-réglée avant son inscription).
create function public.ma_signature() returns text
language sql stable security definer set search_path = '' as $$
  select s.html from public.signatures s, public.membres m
  where m.id = public.membre_courant_id() and (s.membre = m.id or (s.membre is null and s.email = lower(m.email)))
  order by (s.membre is not null) desc limit 1
$$;

-- 3. Noter un nouveau mail parti de l'appli : une conversation qui commence (son fil, c'est lui).
create function public.noter_nouveau_mail(p_perso boolean, p_message_id text, p_de text, p_a text[], p_cc text[], p_cci text[],
                                          p_objet text, p_texte text, p_pieces jsonb, p_dossier uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi uuid := public.membre_courant_id();
  v_client uuid;
  v_id uuid;
  v_courriel constant text := '^[^@\s]+@[^@\s]+\.[^@\s]+$';
begin
  perform public.exiger_bureau();
  if p_message_id !~ '^<[^<>\s]+>$' or char_length(p_message_id) > 900 or p_de !~ v_courriel
     or cardinality(p_a) not between 1 and 20 or cardinality(coalesce(p_cc, '{}')) > 20 or cardinality(coalesce(p_cci, '{}')) > 50
     or exists (select 1 from unnest(p_a || coalesce(p_cc, '{}') || coalesce(p_cci, '{}')) x where x !~ v_courriel or char_length(x) > 320)
     or char_length(btrim(coalesce(p_objet, ''))) not between 1 and 500
     or jsonb_typeof(coalesce(p_pieces, '[]')) <> 'array' or jsonb_array_length(coalesce(p_pieces, '[]')) > 10 then
    raise exception 'Mail inattendu' using errcode = '22023';
  end if;
  if p_perso and not exists (select 1 from public.boites where membre = v_moi) then
    raise exception 'Ta boîte n''est pas branchée' using errcode = 'P0002';
  end if;
  if p_dossier is not null then
    select client into v_client from public.dossiers where id = p_dossier;
    if not found then raise exception 'Dossier introuvable' using errcode = 'P0002'; end if;
  end if;
  insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, cc, cci, objet, recu_le, texte, pieces, dossier, client,
                            etat, traite_par, traite_le, envoye_par, boite)
  values (p_message_id, p_message_id, true, case when not p_perso then 'SimTech-VO' end, lower(p_de),
          array(select lower(x) from unnest(p_a) x), array(select lower(x) from unnest(coalesce(p_cc, '{}')) x),
          array(select lower(x) from unnest(coalesce(p_cci, '{}')) x),
          btrim(p_objet), now(), left(coalesce(p_texte, ''), 20000), coalesce(p_pieces, '[]'), p_dossier, v_client,
          'traite', v_moi, now(), v_moi, case when p_perso then v_moi end)
  on conflict (message_id, boite) do nothing
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.signature_sure(text) from public, anon;
grant execute on function public.signature_sure(text) to authenticated;
revoke all on function public.enregistrer_signature(text, uuid, text), public.ma_signature(),
  public.noter_nouveau_mail(boolean, text, text, text[], text[], text[], text, text, jsonb, uuid) from public, anon;
grant execute on function public.enregistrer_signature(text, uuid, text), public.ma_signature(),
  public.noter_nouveau_mail(boolean, text, text, text[], text[], text[], text, text, jsonb, uuid) to authenticated;
