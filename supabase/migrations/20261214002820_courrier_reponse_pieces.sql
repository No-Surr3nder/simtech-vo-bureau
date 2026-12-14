-- Une réponse peut joindre les pièces du dossier (devis, facture) : on note leurs noms et tailles,
-- comme pour un mail relevé. La fonction change de forme : l'ancienne n'a jamais servi en ligne.
drop function public.noter_reponse(uuid, text, text, text[], text, text);

create function public.noter_reponse(p_id uuid, p_message_id text, p_de text, p_a text[], p_objet text, p_texte text, p_pieces jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_nouveau uuid;
begin
  if p_message_id !~ '^<[^<>\s]+>$' or char_length(p_message_id) > 900 or p_de !~ '^[^@\s]+@[^@\s]+$' or cardinality(p_a) not between 1 and 10
     or jsonb_typeof(coalesce(p_pieces, '[]')) <> 'array' or jsonb_array_length(coalesce(p_pieces, '[]')) > 10 then
    raise exception 'Réponse inattendue' using errcode = '22023';
  end if;
  insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, pieces, reference, dossier, client,
                            etat, traite_par, traite_le, envoye_par)
  values (p_message_id, v.fil, true, 'SimTech-VO', lower(p_de), array(select lower(left(x, 320)) from unnest(p_a) as x),
          left(coalesce(p_objet, ''), 500), now(), left(coalesce(p_texte, ''), 20000), coalesce(p_pieces, '[]'), v.reference, v.dossier, v.client,
          'traite', v_moi, now(), v_moi)
  on conflict (message_id) do nothing
  returning id into v_nouveau;
  -- La conversation est réglée : on a répondu.
  update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_par = v_moi, traite_le = now()
  where fil = v.fil and not sortant and etat in ('a_traiter', 'en_cours');
  return v_nouveau;
end $$;
revoke all on function public.noter_reponse(uuid, text, text, text[], text, text, jsonb) from public, anon;
grant execute on function public.noter_reponse(uuid, text, text, text[], text, text, jsonb) to authenticated;
