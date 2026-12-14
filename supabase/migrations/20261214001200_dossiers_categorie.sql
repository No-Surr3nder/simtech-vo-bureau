-- Les dossiers ont leurs propres notifications (et leur interrupteur dans les réglages).
-- À part : une nouvelle valeur d'énumération ne s'utilise qu'une fois validée.
alter type public.categorie_notification add value if not exists 'dossiers';
