-- Correctif : le journal d'audit repère chaque ligne par son identifiant « id ». Le plan de comptes,
-- les comptes des catégories et les exercices en reçoivent un (leur clé reste le numéro, la catégorie, l'année).
alter table public.comptes add column id uuid not null unique default gen_random_uuid();
alter table public.comptes_par_categorie add column id uuid not null unique default gen_random_uuid();
alter table public.exercices add column id uuid not null unique default gen_random_uuid();
