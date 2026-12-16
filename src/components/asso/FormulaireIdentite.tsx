'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { reglerIdentiteAction, type EtatFormulaire } from '@/lib/asso/actions';
import type { Identite } from '@/lib/pdf/types';

function Champ({ nom, libelle, valeur, aide, mono = false, ...autres }: { nom: string; libelle: string; valeur?: string | number | null; aide?: string; mono?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid gap-1.5">
      <span className="etiquette">{libelle}{aide && <span className="font-normal text-doux"> ({aide})</span>}</span>
      <input name={nom} defaultValue={valeur ?? ''} className={`champ ${mono ? 'font-mono' : ''}`} autoComplete="off" {...autres} />
    </label>
  );
}

/** Ce qui sort sur les devis et les factures. Un champ vide sort en jaune « [à compléter] ». */
export function FormulaireIdentite({ identite: i }: { identite: Identite | null }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(reglerIdentiteAction, {});
  return (
    <form onSubmit={envoyer} className="formulaire-tache">
      <fieldset className="grid gap-4">
        <legend className="titre-groupe">L’association</legend>
        <div className="deux-champs">
          <Champ nom="nom" libelle="Nom d’usage" valeur={i?.nom} maxLength={200} />
          <Champ nom="nom_legal" libelle="Nom légal" valeur={i?.nom_legal} maxLength={200} />
        </div>
        <Champ nom="forme" libelle="Forme" valeur={i?.forme} maxLength={200} placeholder="Association loi 1901" />
        <div className="deux-champs">
          <Champ nom="rna" libelle="RNA" valeur={i?.rna} maxLength={20} mono />
          <Champ nom="siret" libelle="SIRET" aide="14 chiffres" valeur={i?.siret} maxLength={20} inputMode="numeric" mono />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">Siège (celui des statuts)</legend>
        <Champ nom="adresse" libelle="Adresse" valeur={i?.siege.adresse} maxLength={200} />
        <div className="deux-champs" style={{ gridTemplateColumns: 'minmax(0, 0.6fr) minmax(0, 1.4fr)' }}>
          <Champ nom="code_postal" libelle="Code postal" valeur={i?.siege.code_postal} maxLength={10} inputMode="numeric" />
          <Champ nom="ville" libelle="Ville" valeur={i?.siege.ville} maxLength={120} />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">Contact et représentant</legend>
        <div className="deux-champs">
          <Champ nom="email" libelle="E-mail" valeur={i?.email} maxLength={200} type="email" />
          <Champ nom="telephone" libelle="Téléphone" valeur={i?.telephone} maxLength={30} type="tel" />
        </div>
        <Champ nom="site" libelle="Site" valeur={i?.site} maxLength={200} />
        <div className="deux-champs">
          <Champ nom="representant_nom" libelle="Signataire" valeur={i?.representant.nom} maxLength={120} />
          <Champ nom="representant_qualite" libelle="Qualité" valeur={i?.representant.qualite} maxLength={80} placeholder="Président" />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">TVA</legend>
        <label className="grid gap-1.5">
          <span className="etiquette">L’asso est-elle soumise à la TVA ?</span>
          <select name="assujettie" defaultValue={i?.tva.assujettie ? 'oui' : 'non'} className="champ">
            <option value="non">Non : les prix sont nets</option>
            <option value="oui">Oui</option>
          </select>
        </label>
        <label className="grid gap-1.5">
          <span className="etiquette">Mention imprimée sous le total</span>
          <textarea name="tva_mention" rows={2} maxLength={300} defaultValue={i?.tva.mention ?? ''} className="champ" />
          <span className="aide">À faire valider par un comptable : la phrase dépend de la base de la franchise (par exemple l’article 293 B du CGI). Tant qu’elle est vide, les devis restent en brouillon.</span>
        </label>
        <input type="hidden" name="tva_numero" value={i?.tva.numero ?? ''} />
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">Assurance responsabilité civile</legend>
        <div className="deux-champs">
          <Champ nom="assureur" libelle="Assureur" valeur={i?.assurance.assureur} maxLength={120} />
          <Champ nom="police" libelle="N° de contrat" valeur={i?.assurance.police} maxLength={60} mono />
        </div>
        <p className="aide -mt-2">Cités dans la décharge (article « Assurances »). Recopie-les depuis l’attestation.</p>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">Banque (pour les factures)</legend>
        <Champ nom="titulaire" libelle="Titulaire du compte" valeur={i?.banque.titulaire} maxLength={120} />
        <div className="deux-champs" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 0.8fr)' }}>
          <Champ nom="iban" libelle="IBAN" valeur={i?.banque.iban} maxLength={42} mono />
          <Champ nom="bic" libelle="BIC" valeur={i?.banque.bic} maxLength={11} mono />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="titre-groupe">Paiement</legend>
        <Champ nom="delai_jours" libelle="Délai de paiement" aide="en jours" valeur={i?.conditions_paiement.delai_jours ?? 30} inputMode="numeric" maxLength={2} />
        <label className="grid gap-1.5">
          <span className="etiquette">Pénalités de retard</span>
          <textarea name="penalites" rows={3} maxLength={600} defaultValue={i?.conditions_paiement.penalites ?? ''} className="champ" />
        </label>
      </fieldset>

      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      {etat.ok && <p role="status" className="succes">{etat.ok}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Enregistrer'}</button>
      </div>
    </form>
  );
}
