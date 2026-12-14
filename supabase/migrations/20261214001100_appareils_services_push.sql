-- Un appareil ne s'enregistre qu'avec l'adresse d'un service de notification de navigateur
-- (Google, Apple, Mozilla, Microsoft) : le serveur n'écrit jamais ailleurs, même si quelqu'un
-- appelle enregistrer_abonnement() sans passer par l'appli.
alter table public.abonnements_push add constraint abonnements_push_service_connu check (
  endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|web\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/'
);
