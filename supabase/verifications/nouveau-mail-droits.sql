-- Vérification du nouveau mail et des signatures, dans une transaction annulée (rien n'est gardé).
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'nm-admin.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'nm-membre.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'nm-form.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (id, user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-00000000a101', '00000000-0000-4000-8000-0000000000a1', 'nm-admin.test@exemple.fr', 'Ada', 'Test', 'president', true),
  ('00000000-0000-4000-8000-00000000a201', '00000000-0000-4000-8000-0000000000a2', 'nm-membre.test@exemple.fr', 'Max', 'Test', 'secretaire', false),
  ('00000000-0000-4000-8000-00000000a301', '00000000-0000-4000-8000-0000000000a3', 'nm-form.test@exemple.fr', 'Fred', 'Test', 'formateur', false);
set local role authenticated;

-- Un membre : sa signature, pas celle d'un autre ; rien de dangereux.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$ begin
  perform public.enregistrer_signature('<table><tr><td><b>Max</b> · SimTech-VO</td></tr></table>');
  if public.ma_signature() is null then raise exception 'ECHEC : signature non lue'; end if;
  begin
    perform public.enregistrer_signature('<b>x</b>', '00000000-0000-4000-8000-00000000a101');
    raise exception 'ECHEC : un membre change la signature d''un autre';
  exception when insufficient_privilege then null; end;
  begin
    perform public.enregistrer_signature('<b>x</b>', null, 'autre.test@exemple.fr');
    raise exception 'ECHEC : un membre règle une adresse';
  exception when insufficient_privilege then null; end;
  begin
    perform public.enregistrer_signature('<img src=x onerror=alert(1)>');
    raise exception 'ECHEC : attribut on… accepté';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.enregistrer_signature('<script>alert(1)</script>');
    raise exception 'ECHEC : script accepté';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.enregistrer_signature('<a href="javascript:alert(1)">x</a>');
    raise exception 'ECHEC : lien javascript accepté';
  exception when invalid_parameter_value then null; end;
  if not public.signature_sure('<table><tr><td><img src="https://simtech-vo.fr/icones/icone-192.png" style="display:block"><a href="mailto:x@exemple.fr">x</a> <span style="color:#F97316;">&#9679;</span></td></tr></table>') then
    raise exception 'ECHEC : une signature normale est refusée';
  end if;
end $$;

-- Un administrateur : la signature d'une adresse pas encore inscrite, retrouvée à l'inscription.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$ begin
  perform public.enregistrer_signature('<b>Fred</b>', null, 'NM-Form.test@exemple.fr');
  perform public.enregistrer_signature('<b>Ada</b>');
  if (select count(*) from public.signatures where html in ('<b>Fred</b>', '<b>Ada</b>') or html like '%Max%') <> 3 then raise exception 'ECHEC : signatures attendues : 3'; end if;
end $$;

-- Un formateur : ni signatures, ni envoi.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.signatures) then raise exception 'ECHEC : un formateur lit les signatures'; end if;
  begin
    perform public.noter_nouveau_mail(false, '<t1@exemple.fr>', 'contact@exemple.fr', array['a@exemple.fr'], '{}', '{}', 'Objet', 'Texte', '[]', null);
    raise exception 'ECHEC : un formateur note un mail';
  exception when insufficient_privilege then null; end;
end $$;

-- Le bureau : un nouveau mail de contact@, avec copies ; refus des adresses fausses et d'une boîte pas branchée.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
declare v uuid;
begin
  v := public.noter_nouveau_mail(false, '<t2@exemple.fr>', 'contact@exemple.fr', array['A@Exemple.fr'], array['b@exemple.fr'], array['c@exemple.fr'], 'Proposition', 'Bonjour', '[]', null);
  if (select fil from public.mails where id = v) <> '<t2@exemple.fr>' then raise exception 'ECHEC : fil'; end if;
  if (select a[1] || cc[1] || cci[1] from public.mails where id = v) <> 'a@exemple.frb@exemple.frc@exemple.fr' then raise exception 'ECHEC : copies'; end if;
  if (select etat::text from public.mails where id = v) <> 'traite' or (select boite from public.mails where id = v) is not null then raise exception 'ECHEC : état ou boîte'; end if;
  begin
    perform public.noter_nouveau_mail(false, '<t3@exemple.fr>', 'contact@exemple.fr', array['pas-une-adresse'], '{}', '{}', 'Objet', 'Texte', '[]', null);
    raise exception 'ECHEC : adresse fausse acceptée';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.noter_nouveau_mail(true, '<t4@exemple.fr>', 'max@exemple.fr', array['a@exemple.fr'], '{}', '{}', 'Objet', 'Texte', '[]', null);
    raise exception 'ECHEC : boîte pas branchée acceptée';
  exception when no_data_found then null; end;
end $$;

select 'ok : nouveau mail et signatures vérifiés' as resultat;
rollback;
