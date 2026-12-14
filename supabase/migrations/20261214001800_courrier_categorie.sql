-- Le courrier a ses propres notifications (et son interrupteur dans les réglages).
-- À part : une nouvelle valeur d'enum ne peut pas servir dans la transaction qui la crée.
alter type public.categorie_notification add value if not exists 'courrier';
