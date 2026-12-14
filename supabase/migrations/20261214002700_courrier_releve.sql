-- Étape 3 : le relevé du courrier toutes les 5 minutes. La base appelle le serveur de l'appli
-- (/cron/courrier) avec le jeton rangé dans son coffre. Appliquée une fois le code en ligne.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule('releve-courrier', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://bureau.simtech-vo.fr/cron/courrier',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'jeton_courrier')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$cron$);
