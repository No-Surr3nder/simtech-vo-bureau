-- Répondre depuis l'appli : la réponse part de contact@ (SMTP), se range dans les envoyés de la
-- boîte (IMAP), et la base la note aussitôt dans la conversation, avec qui l'a écrite. Le relevé
-- des envoyés la reconnaîtra (même identifiant) et ne l'ajoutera pas deux fois.

alter table public.mails add column envoye_par uuid references public.membres (id);
comment on column public.mails.envoye_par is 'Le membre qui a répondu depuis l''appli (vide pour un mail relevé).';

create function public.noter_reponse(p_id uuid, p_message_id text, p_de text, p_a text[], p_objet text, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.mails := public.exiger_mail(p_id);
  v_moi uuid := public.membre_courant_id();
  v_nouveau uuid;
begin
  if p_message_id !~ '^<[^<>\s]{3,900}>$' or p_de !~ '^[^@\s]+@[^@\s]+$' or cardinality(p_a) not between 1 and 10 then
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
revoke all on function public.noter_reponse(uuid, text, text, text[], text, text) from public, anon;
grant execute on function public.noter_reponse(uuid, text, text, text[], text, text) to authenticated;
