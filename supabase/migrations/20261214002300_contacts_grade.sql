-- Le grade d'un contact (Capitaine, Commandant…), facultatif : pour écrire juste au bon interlocuteur.

alter table public.contacts add column grade text check (grade is null or char_length(grade) between 1 and 60);

drop function public.enregistrer_contact(uuid, uuid, text, text, text, text, text);
create function public.enregistrer_contact(
  p_id uuid, p_client uuid, p_prenom text, p_nom text, p_fonction text, p_email text, p_telephone text, p_grade text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  perform public.exiger_bureau();
  if v_id is null then
    insert into public.contacts (client, prenom, nom, grade, fonction, email, telephone)
    values (p_client, nullif(btrim(p_prenom), ''), btrim(p_nom), nullif(btrim(coalesce(p_grade, '')), ''), nullif(btrim(p_fonction), ''),
            nullif(lower(btrim(p_email)), ''), nullif(btrim(p_telephone), ''))
    returning id into v_id;
  else
    update public.contacts set
      prenom = nullif(btrim(p_prenom), ''), nom = btrim(p_nom), grade = nullif(btrim(coalesce(p_grade, '')), ''),
      fonction = nullif(btrim(p_fonction), ''), email = nullif(lower(btrim(p_email)), ''), telephone = nullif(btrim(p_telephone), '')
    where id = v_id;
    if not found then
      raise exception 'Contact introuvable' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end $$;
revoke all on function public.enregistrer_contact(uuid, uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.enregistrer_contact(uuid, uuid, text, text, text, text, text, text) to authenticated;
