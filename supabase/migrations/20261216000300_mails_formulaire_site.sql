-- Les mails du formulaire de simtech-vo.fr partent de contact@ pour le compte de la personne
-- (« Répondre à ») : le relevé les prenait pour des mails envoyés par l'asso. Il les reconnaît
-- désormais ; on corrige ceux déjà relevés : l'expéditeur est la personne, relue dans le mail
-- (rubriques « Prénom : », « Nom : », « E-mail : »). Le texte du mail n'est pas touché.
update public.mails m set
  sortant = false,
  de_adresse = lower(btrim(substring(m.texte from '(?:^|\n)E-mail : ([^\n]+)'))),
  de_nom = nullif(left(btrim(concat_ws(' ',
    btrim(substring(m.texte from '(?:^|\n)Prénom : ([^\n]+)')),
    btrim(substring(m.texte from '(?:^|\n)Nom : ([^\n]+)')))), 200), '')
where m.boite is null
  and m.sortant
  and m.objet like '[Site]%'
  and m.texte like '%Envoyé depuis le formulaire de simtech-vo.fr%'
  and lower(btrim(substring(m.texte from '(?:^|\n)E-mail : ([^\n]+)'))) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$';
