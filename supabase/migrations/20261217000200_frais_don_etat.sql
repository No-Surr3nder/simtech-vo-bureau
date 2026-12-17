-- Un frais dont le membre ne demande pas le remboursement : un don à l'asso (abandon de frais).
-- La valeur est ajoutée seule : une nouvelle valeur d'énumération ne sert qu'après sa validation.
alter type public.etat_frais add value if not exists 'don';
