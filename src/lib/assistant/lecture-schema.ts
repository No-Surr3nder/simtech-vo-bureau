import * as z from 'zod/v4';

/** Ce que l'assistant tire d'un mail. Un champ absent du mail reste null : rien n'est deviné. */
export const schemaLecture = z.object({
  resume: z.string().describe('Une phrase pour le bureau : qui demande quoi. Ex. « Le SDIS Exemple demande une formation VO pour 10 stagiaires en janvier. »'),
  nature: z.enum(['demande_formation', 'demande_tarif', 'question', 'administratif', 'partenariat', 'autre']),
  personne: z.object({
    prenom: z.string().nullable(),
    nom: z.string().nullable(),
    grade: z.string().nullable().describe('Tel qu’écrit dans la signature : Capitaine, Commandant, Lieutenant…'),
    fonction: z.string().nullable(),
    telephone: z.string().nullable().describe('Tel qu’écrit dans le mail'),
    organisme: z.string().nullable().describe('SDIS, CIS, entreprise… tel qu’écrit'),
  }),
  demande: z.object({
    formation: z.string().nullable(),
    stagiaires: z.number().int().nullable(),
    periode: z.string().nullable().describe('En clair, tel que demandé : « janvier 2027 », « avant l’été »'),
    lieu: z.string().nullable(),
  }),
  titre_dossier: z.string().nullable().describe('Titre court si un dossier s’impose : « Formation VO · SDIS Exemple ». Null sinon.'),
  evenement: z.object({
    titre: z.string(),
    jour: z.string().describe('AAAA-MM-JJ'),
    sorte: z.enum(['reunion', 'formation']),
  }).nullable().describe('Seulement si le mail donne un jour précis'),
  tache: z.string().nullable().describe('La prochaine chose à faire pour le bureau, à l’impératif et courte. Null si rien.'),
});

export type LectureMail = z.infer<typeof schemaLecture>;

/** Ce que l'écran reçoit : la lecture, et ce qui existe déjà dans l'appli. */
export interface LectureAffichee {
  lecture: LectureMail;
  adresse: string | null;
  fiche: string | null;
  client: { id: string; nom: string } | null;
  dossier: { id: string; titre: string } | null;
}
