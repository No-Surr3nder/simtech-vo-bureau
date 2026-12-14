-- Correctif : PostgreSQL n'accepte pas une répétition au-delà de 255 dans une expression régulière.
-- La longueur de l'identifiant se vérifie à part.
create or replace function public.noter_reponse(p_id uuid, p_message_id text, p_de text, p_a text[], p_objet text, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_nouveau uuid;
begin
  if p_message_id !~ '^<[^<>\s]+>$' or char_length(p_message_id) > 900 or p_de !~ '^[^@\s]+@[^@\s]+$' or cardinality(p_a) not between 1 and 10 then
    raise exception 'Réponse inattendue' using errcode = '22023';
  end if;
  insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, reference, dossier, client,
                            etat, traite_par, traite_le, envoye_par)
  values (p_message_id, v.fil, true, 'SimTech-VO', lower(p_de), array(select lower(left(x, 320)) from unnest(p_a) as x),
          left(coalesce(p_objet, ''), 500), now(), left(coalesce(p_texte, ''), 20000), v.reference, v.dossier, v.client,
          'traite', v_moi, now(), v_moi)
  on conflict (message_id) do nothing
  returning id into v_nouveau;
  -- La conversation est réglée : on a répondu.
  update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_par = v_moi, traite_le = now()
  where fil = v.fil and not sortant and etat in ('a_traiter', 'en_cours');
  return v_nouveau;
end $$;
