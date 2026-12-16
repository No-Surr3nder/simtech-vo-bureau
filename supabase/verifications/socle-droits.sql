-- Vérification des droits du socle, à lancer dans une transaction annulée (rien n'est gardé).
-- Elle crée deux personnes fictives, se met à leur place et vérifie ce que chacune peut faire.
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin.test@exemple.fr', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000f1', 'formateur.test@exemple.fr', 'authenticated', 'authenticated');
insert into public.membres (user_id, email, prenom, nom, role, est_admin) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin.test@exemple.fr', 'Admin', 'Test', 'president', true),
  ('00000000-0000-4000-8000-0000000000f1', 'formateur.test@exemple.fr', 'Form', 'Test', 'formateur', false);

-- Le formateur ne voit que lui-même et ne peut inviter personne.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.membres) <> 1 then raise exception 'ECHEC : le formateur voit d''autres membres'; end if;
  begin
    perform public.inviter_membre('x@exemple.fr', 'X', 'Y', 'formateur');
    raise exception 'ECHEC : le formateur a pu inviter';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.journal) <> 0 then raise exception 'ECHEC : le formateur lit le journal'; end if;
end $$;

-- L'administrateur voit tout, invite, et son geste est journalisé à son nom.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare v uuid;
begin
  -- La base de production a déjà ses vrais membres : on compte ceux de l'essai.
  if (select count(*) from public.membres where email like '%.test@exemple.fr') <> 2 then raise exception 'ECHEC : l''admin ne voit pas tout le monde'; end if;
  v := public.inviter_membre('Nouveau@Exemple.fr', 'Nouveau', 'Membre', 'membre_bureau');
  if (select email from public.membres where id = v) <> 'nouveau@exemple.fr' then raise exception 'ECHEC : adresse non normalisée'; end if;
  if not exists (select 1 from public.journal j join public.membres m on m.id = j.auteur where j.objet_id = v::text and m.prenom = 'Admin') then
    raise exception 'ECHEC : invitation non journalisée au nom de l''admin';
  end if;
  begin
    perform public.changer_acces_membre(public.membre_courant_id(), false);
    raise exception 'ECHEC : l''admin a pu se retirer lui-même';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok : droits du socle vérifiés' as resultat;
rollback;
