-- Le relevé lit aussi les mails envoyés (dossier « Envoyés » de contact@) : une réponse partie
-- depuis Infomaniak Mail règle le mail auquel elle répond, même si elle est relevée avant lui.
-- L'écran montre l'état des deux relevés (boîte de réception et envoyés).

create or replace function public.ranger_mails(p_mails jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  v_id uuid;
  v_fil text;
  v_sortant boolean;
  v_recu timestamptz;
  v_reference text;
  v_publicite boolean;
  v_adresse text;
  v_dossier uuid;
  v_client uuid;
  v_etat public.etat_mail;
  v_resp uuid;
  v_bin uuid;
  v_qui text;
  v_m record;
  v_ajoutes int := 0;
  v_ranges int := 0;
begin
  if jsonb_typeof(p_mails) <> 'array' or jsonb_array_length(p_mails) > 100 then
    raise exception 'Lot de mails inattendu' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(p_mails) loop
    continue when exists (select 1 from public.mails where message_id = e ->> 'message_id');
    v_fil := coalesce(nullif(e ->> 'fil', ''), e ->> 'message_id');
    v_sortant := coalesce((e ->> 'sortant')::boolean, false);
    v_recu := (e ->> 'recu_le')::timestamptz;
    v_reference := nullif(e ->> 'reference', '');
    v_publicite := coalesce((e ->> 'publicite')::boolean, false) and not v_sortant;
    -- L'autre partie : l'expéditeur d'un mail reçu, le premier destinataire d'un mail envoyé.
    v_adresse := lower(case when v_sortant then e -> 'a' ->> 0 else e ->> 'de_adresse' end);
    v_dossier := null;
    v_client := null;

    select m.dossier, m.client into v_dossier, v_client from public.mails m
    where m.fil = v_fil and (m.dossier is not null or m.client is not null) order by m.recu_le desc limit 1;
    if v_dossier is null and v_reference is not null then
      select coalesce(
        (select dossier from public.devis where numero = v_reference),
        (select dossier from public.factures where numero = v_reference),
        (select f.dossier from public.avoirs a join public.factures f on f.id = a.facture where a.numero = v_reference)
      ) into v_dossier;
    end if;
    if v_dossier is null and v_client is null and v_adresse is not null and not v_publicite then
      select min(c.client::text)::uuid into v_client from public.contacts c where c.email = v_adresse
      having count(distinct c.client) = 1;
      if v_client is not null then
        select min(d.id::text)::uuid into v_dossier from public.dossiers d where d.client = v_client and d.clos_le is null
        having count(*) = 1;
      end if;
    end if;
    if v_dossier is not null then
      select d.client into v_client from public.dossiers d where d.id = v_dossier;
    end if;

    v_etat := case
      when v_sortant then 'traite'
      when v_publicite then 'ignore'
      when v_recu < now() - interval '7 days' then 'traite'
      -- Déjà répondu : la réponse (relevée dans les envoyés) est arrivée avant le mail lui-même.
      when exists (select 1 from public.mails r where r.fil = v_fil and r.sortant and r.recu_le >= v_recu) then 'traite'
      else 'a_traiter' end;

    insert into public.mails (message_id, fil, sortant, de_nom, de_adresse, a, objet, recu_le, texte, pieces, publicite, reference,
                              dossier, client, etat, traite_le, uid_imap)
    values (e ->> 'message_id', v_fil, v_sortant, nullif(left(e ->> 'de_nom', 200), ''), left(lower(e ->> 'de_adresse'), 320),
            coalesce(array(select lower(left(x, 320)) from jsonb_array_elements_text(e -> 'a') as x limit 50), '{}'),
            left(coalesce(e ->> 'objet', ''), 500), v_recu, left(coalesce(e ->> 'texte', ''), 20000), coalesce(e -> 'pieces', '[]'),
            v_publicite, v_reference, v_dossier, v_client, v_etat, case when v_etat = 'traite' then now() end, (e ->> 'uid')::bigint)
    returning id into v_id;
    v_ajoutes := v_ajoutes + 1;
    if v_dossier is not null or v_client is not null then
      v_ranges := v_ranges + 1;
    end if;

    if v_sortant then
      -- Une réponse est partie (depuis l'appli ou la boîte) : les mails reçus avant, dans ce fil, sont réglés.
      update public.mails set etat = 'traite', pris_par = null, pris_le = null, traite_le = now()
      where fil = v_fil and not sortant and etat in ('a_traiter', 'en_cours') and recu_le <= v_recu;
    elsif v_etat = 'a_traiter' and v_recu > now() - interval '1 day' then
      -- Prévenir : le responsable du dossier, sinon tout le bureau (regroupé).
      select d.responsable, d.binome into v_resp, v_bin from public.dossiers d where d.id = v_dossier;
      v_qui := coalesce((select c.nom from public.clients c where c.id = v_client), nullif(e ->> 'de_nom', ''), e ->> 'de_adresse');
      if v_resp is not null then
        perform public.notifier(v_resp, 'courrier', left(v_qui, 80) || ' a écrit', left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'mail:' || v_fil);
        perform public.notifier(v_bin, 'courrier', left(v_qui, 80) || ' a écrit', left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'mail:' || v_fil);
      else
        for v_m in select id from public.membres where actif and role <> 'formateur' loop
          perform public.notifier(v_m.id, 'courrier', 'Nouveau mail de ' || left(v_qui, 80), left(coalesce(e ->> 'objet', ''), 200), '/courrier/' || v_id, 'courrier');
        end loop;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ajoutes', v_ajoutes, 'ranges', v_ranges);
end $$;

-- Pour l'écran : « Relevé il y a 3 min » (le plus ancien des deux relevés), ou ce qui ne va pas.
create or replace function public.dernier_releve() returns table (releve_le timestamptz, erreur text, maj_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select min(r.releve_le), (array_agg(r.erreur order by r.maj_le desc) filter (where r.erreur is not null))[1], max(r.maj_le)
  from public.releve_courrier r
  where public.est_du_bureau()
  having count(*) > 0
$$;
