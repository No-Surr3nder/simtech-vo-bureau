-- Vérification des réponses depuis l'appli, dans une transaction annulée : rien n'est gardé.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'rep-a.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000e3', 'rep-f.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e1', 'rep-a.test@exemple.fr', 'A', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000e003', '00000000-0000-4000-8000-0000000000e3', 'rep-f.test@exemple.fr', 'F', 'Test', 'formateur', false);

-- Le serveur range un mail reçu.
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<q-rep@exemple.fr>', 'de_nom', 'Paul Essai',
  'de_adresse', 'paul.rep@exemple.fr', 'objet', 'Question', 'recu_le', now() - interval '1 hour', 'texte', 'Bonjour ?', 'uid', 1)));
reset role;
set local role authenticated;

-- F (formateur) ne répond pas ; A répond une fois (deux fois le même identifiant : une seule ligne).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e3","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.noter_reponse('00000000-0000-4000-8000-000000000000', '<x@exemple.fr>', 'contact@exemple.fr', array['a@exemple.fr'], 'Re: x', 'x', '[]'::jsonb);
    raise exception 'ECHEC : un formateur répond';
  exception when insufficient_privilege or sqlstate 'P0002' then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$
declare
  v_mail uuid := (select id from public.mails where message_id = '<q-rep@exemple.fr>');
  v_rep uuid;
begin
  begin
    perform public.noter_reponse(v_mail, 'pas un identifiant', 'contact@exemple.fr', array['paul.rep@exemple.fr'], 'Re: Question', 'Oui.', '[]'::jsonb);
    raise exception 'ECHEC : identifiant invalide accepté';
  exception when sqlstate '22023' then null; end;
  v_rep := public.noter_reponse(v_mail, '<rep-1@exemple.fr>', 'contact@exemple.fr', array['paul.rep@exemple.fr'], 'Re: Question', 'Oui.',
    jsonb_build_array(jsonb_build_object('nom', 'Devis-D-2027-004.pdf', 'type', 'application/pdf', 'taille', 1234)));
  if v_rep is null then raise exception 'ECHEC : réponse non notée'; end if;
  perform public.noter_reponse(v_mail, '<rep-1@exemple.fr>', 'contact@exemple.fr', array['paul.rep@exemple.fr'], 'Re: Question', 'Oui.', '[]'::jsonb);
  if (select count(*) from public.mails where message_id = '<rep-1@exemple.fr>') <> 1 then raise exception 'ECHEC : réponse notée deux fois'; end if;
  if (select envoye_par from public.mails where id = v_rep) <> '00000000-0000-4000-8000-00000000e001'
     or not (select sortant from public.mails where id = v_rep)
     or (select fil from public.mails where id = v_rep) <> '<q-rep@exemple.fr>' then
    raise exception 'ECHEC : réponse mal notée';
  end if;
  if (select etat from public.mails where id = v_mail) <> 'traite' then raise exception 'ECHEC : conversation pas réglée'; end if;
  if (select pieces -> 0 ->> 'nom' from public.mails where id = v_rep) <> 'Devis-D-2027-004.pdf' then raise exception 'ECHEC : pièce jointe pas notée'; end if;
  if exists (select 1 from public.journal where objet = 'mails' and apres ? 'texte') then raise exception 'ECHEC : texte dans le journal'; end if;
end $$;

-- Le relevé des envoyés retrouve la même réponse : rien de neuf.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ begin
  if (public.ranger_mails(jsonb_build_array(jsonb_build_object('message_id', '<rep-1@exemple.fr>', 'fil', '<q-rep@exemple.fr>', 'sortant', true,
      'de_adresse', 'contact@exemple.fr', 'a', jsonb_build_array('paul.rep@exemple.fr'), 'recu_le', now(), 'uid', 9))) ->> 'ajoutes')::int <> 0 then
    raise exception 'ECHEC : la réponse revient en double par le relevé';
  end if;
end $$;

select 'ok : réponses vérifiées' as resultat;
rollback;
