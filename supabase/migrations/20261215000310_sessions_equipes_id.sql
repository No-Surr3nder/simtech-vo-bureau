-- Le journal d'audit repère chaque ligne par sa colonne « id » : l'équipe en reçoit une.
alter table public.equipes add column id uuid not null default gen_random_uuid() unique;
