import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';

interface Branchee { adresse: string; releve: string; repris: number }

/** Brancher ma boîte prénom@ : l'adresse et son mot de passe, gardé chiffré ; personne d'autre ne voit rien. */
export function ReglageBoite({ branchee, adresseProposee }: { branchee: Branchee | null; adresseProposee: string }) {
  return (
    <>
      {branchee
        ? (
          <div className="carte p-4">
            <div className="flex items-start gap-3">
              <span className="point-verif ok mt-0.5"><Icone nom="coche" className="size-3.5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{branchee.adresse}</p>
                <p className="text-sm text-doux">Branchée · relevée à {branchee.releve}, toutes les 5 minutes · {branchee.repris} mails repris (12 derniers mois)</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="bouton bouton-secondaire bouton-petit">Changer le mot de passe</button>
              <button type="button" className="bouton bouton-secondaire bouton-petit lien-danger">Débrancher</button>
            </div>
            <p className="aide">Débrancher efface ta boîte de l’appli. Tes mails restent dans ta boîte Infomaniak.</p>
          </div>
        )
        : (
          <form className="carte grid gap-4 p-4">
            <p className="text-[15px]">Tes mails <b className="font-semibold">{adresseProposee}</b> arrivent dans Messages › Ma boîte, et tu réponds depuis l’appli, avec ton adresse.</p>
            <div>
              <label className="etiquette" htmlFor="boite-adresse">Ton adresse de l’asso</label>
              <input id="boite-adresse" className="champ" type="email" defaultValue={adresseProposee} autoComplete="email" />
            </div>
            <div>
              <label className="etiquette" htmlFor="boite-mdp">Mot de passe de cette boîte</label>
              <input id="boite-mdp" className="champ" type="password" autoComplete="off" placeholder="••••••••••••" />
              <p className="aide">Mieux : un mot de passe d’application, créé pour le Bureau dans Infomaniak. Tu peux le couper à tout moment sans toucher au reste.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="bouton bouton-principal">Tester et brancher</button>
              <span className="text-sm text-doux">L’appli essaie d’abord la connexion.</span>
            </div>
          </form>
        )}

      <TitreSection>Ta vie privée</TitreSection>
      <ul className="liste">
        <li className="ligne items-start"><Icone nom="cadenas" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Toi seul vois ta boîte.</b> Ni les autres membres, ni un administrateur, ni le journal du bureau.</span></li>
        <li className="ligne items-start"><Icone nom="cadenas" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Le mot de passe est gardé chiffré</b> dans le coffre de la base. Personne ne peut le lire ni le recopier.</span></li>
        <li className="ligne items-start"><Icone nom="coche" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Ta boîte reste intacte.</b> L’appli lit sans rien supprimer ni marquer lu ; elle n’écrit que tes réponses, dans tes envoyés.</span></li>
        <li className="ligne items-start"><Icone nom="dossier" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Tu partages ce que tu veux.</b> Un mail d’affaire se partage dans son dossier : le bureau voit cette conversation, rien d’autre.</span></li>
      </ul>
    </>
  );
}
