-- Testeurs SimFlow : on accole un SDIS (un client du Bureau) à un testeur ou à une invitation, par son
-- adresse, pour savoir qui teste chez qui. Les testeurs eux-mêmes restent dans la base de SimFlow.

create table public.testeurs_clients (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and email like '%_@_%._%' and char_length(email) <= 200),
  client uuid not null references public.clients (id) on delete cascade,
  ajoute_par uuid references public.membres (id),
  ajoute_le timestamptz not null default now()
);
comment on table public.testeurs_clients is 'Le SDIS (client) d''un testeur SimFlow, repéré par son adresse.';
create index testeurs_clients_client_idx on public.testeurs_clients (client);
alter table public.testeurs_clients enable row level security;
revoke all on public.testeurs_clients from anon, authenticated;
grant select on public.testeurs_clients to authenticated;
create policy "Le bureau voit les SDIS des testeurs" on public.testeurs_clients for select to authenticated using ((select public.est_du_bureau()));
create trigger testeurs_clients_journal after insert or update or delete on public.testeurs_clients for each row execute function public.journaliser();

-- Accoler un SDIS à une adresse (ou le retirer avec un client vide).
create function public.accoler_sdis(p_email text, p_client uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform public.exiger_bureau();
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Adresse inattendue' using errcode = '22023';
  end if;
  if p_client is null then
    delete from public.testeurs_clients where email = v_email;
    return;
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'Client introuvable' using errcode = 'P0002';
  end if;
  insert into public.testeurs_clients (email, client, ajoute_par) values (v_email, p_client, public.membre_courant_id())
  on conflict (email) do update set client = excluded.client, ajoute_par = excluded.ajoute_par, ajoute_le = now();
end $$;
revoke all on function public.accoler_sdis(text, uuid) from public, anon;
grant execute on function public.accoler_sdis(text, uuid) to authenticated;
