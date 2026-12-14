import { Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { C, morceaux } from './charte';
import { dateLongue, typo } from './format';
import type { Decharge, Identite } from './types';

const s = StyleSheet.create({
  page: { fontFamily: 'Inter', fontSize: 9, color: C.texte, backgroundColor: '#FFFFFF', paddingBottom: 46 },
  tete: { backgroundColor: C.nuit, color: '#FFFFFF', paddingTop: 18, paddingBottom: 14, paddingHorizontal: 34, borderBottomWidth: 4.5, borderBottomColor: C.orange },
  sur: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8, letterSpacing: 0.8, color: C.orange, textTransform: 'uppercase' },
  titre: { fontWeight: 800, fontSize: 25, letterSpacing: -0.4, marginTop: 5, marginBottom: 6 },
  chapo: { color: C.grisClair, fontSize: 9.5, lineHeight: 1.45, maxWidth: 420 },
  projet: { position: 'absolute', top: 18, right: 34, borderWidth: 1.5, borderColor: C.orangeClair, color: C.orangeClair, fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8, letterSpacing: 0.8, paddingVertical: 2, paddingHorizontal: 7, borderRadius: 3 },
  corps: { paddingHorizontal: 34, paddingTop: 14 },
  parties: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  partie: { flex: 1, borderWidth: 1, borderColor: C.trait, borderRadius: 6, paddingVertical: 7, paddingHorizontal: 10 },
  etiquette: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7, letterSpacing: 0.6, color: C.orangeFonce, textTransform: 'uppercase', marginBottom: 3 },
  valeur: { fontSize: 9.5, fontWeight: 600, lineHeight: 1.35 },
  art: { flexDirection: 'row', marginBottom: 8.5 },
  numero: { width: 22, fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 11, color: C.orange },
  artTitre: { fontWeight: 800, fontSize: 10.5, marginBottom: 2 },
  artTexte: { fontSize: 8.9, lineHeight: 1.5, color: C.corps },
  trou: { backgroundColor: C.aCompleter, color: C.aCompleterTexte, fontWeight: 600 },
  encadre: { backgroundColor: C.alerte, borderLeftWidth: 3, borderLeftColor: C.orange, paddingVertical: 6, paddingHorizontal: 9, marginTop: 2, marginBottom: 12, fontSize: 8.7, lineHeight: 1.45 },
  signatures: { flexDirection: 'row', gap: 10 },
  signature: { flex: 1, height: 112, borderWidth: 1, borderColor: C.trait, borderTopWidth: 2.5, borderTopColor: C.nuit, borderRadius: 5, paddingVertical: 7, paddingHorizontal: 9, justifyContent: 'space-between' },
  aide: { fontSize: 7.5, color: C.gris, lineHeight: 1.4 },
  filigrane: { position: 'absolute', top: 395, left: 0, right: 0, textAlign: 'center', fontSize: 92, fontWeight: 800, color: C.nuit, opacity: 0.045, transform: 'rotate(-32deg)', letterSpacing: 5 },
  pied: { position: 'absolute', left: 34, right: 34, bottom: 16, borderTopWidth: 1.5, borderTopColor: C.nuit, paddingTop: 5, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: C.gris },
});

const Trou = ({ texte }: { texte?: string | null }) =>
  texte?.trim() ? <Text>{texte}</Text> : <Text style={s.trou}>[à compléter]</Text>;

export interface PropsDecharge {
  decharge: Decharge;
  identite: Identite | null;
  /** Numéro du devis (vide tant qu'il est en brouillon). */
  devis: string | null;
  /** La structure qui accueille les exercices, le site et les dates, si on les connaît. */
  accueil: { structure: string | null; site: string | null; dates: string | null };
  /** Le devis n'est pas encore validé : filigrane « BROUILLON ». */
  brouillon?: boolean;
}

/** La décharge de responsabilité, annexe signée avec le devis (texte du dépôt de l'asso). */
export function PageDecharge({ decharge, identite, devis, accueil, brouillon = false }: PropsDecharge) {
  const valide = decharge.statut === 'validé';
  const valeurs = { assureur: identite?.assurance.assureur, police: identite?.assurance.police };
  return (
    <Page size="A4" style={s.page}>
      {brouillon && <Text style={s.filigrane} fixed>BROUILLON</Text>}
      <View style={s.tete}>
        {!valide && <Text style={s.projet}>PROJET · À VALIDER</Text>}
        <Text style={s.sur}>SimTech-VO · Annexe au devis{devis ? ` n° ${devis}` : ''}</Text>
        <Text style={s.titre}>Décharge de responsabilité</Text>
        <Text style={s.chapo}>
          Signée avec l’acceptation de la formation. En signant le devis et la présente décharge, la structure qui accueille les exercices en accepte les conditions. Elle vaut pour les exercices de cette formation, sur le site et aux dates indiqués ci-dessous.
        </Text>
      </View>
      <View style={s.corps}>
        <View style={s.parties}>
          <View style={s.partie}><Text style={s.etiquette}>Structure d’accueil</Text><Text style={s.valeur}><Trou texte={accueil.structure} /></Text></View>
          <View style={s.partie}><Text style={s.etiquette}>Site et dates des exercices</Text><Text style={s.valeur}><Trou texte={accueil.site} />{'\n'}<Trou texte={accueil.dates} /></Text></View>
        </View>
        {decharge.articles.map(([titre, texte], i) => (
          <View key={i} style={s.art} wrap={false}>
            <Text style={s.numero}>{String(i + 1).padStart(2, '0')}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.artTitre}>{typo(titre)}</Text>
              <Text style={s.artTexte}>
                {morceaux(typo(texte), valeurs).map((m, j) => <Text key={j} style={m.trou ? s.trou : undefined}>{m.texte}</Text>)}
              </Text>
            </View>
          </View>
        ))}
        {decharge.encadre?.trim() ? <Text style={s.encadre}>{typo(decharge.encadre)}</Text> : null}
        <View style={s.signatures} wrap={false}>
          <View style={s.signature}><Text style={s.etiquette}>Pour la structure d’accueil</Text><Text style={s.aide}>Nom, qualité, date et signature,{'\n'}précédée de la mention « lu et approuvé »</Text></View>
          <View style={s.signature}><Text style={s.etiquette}>Pour SimTech-VO</Text><Text style={s.aide}>Nom, qualité, date et signature,{'\n'}précédée de la mention « lu et approuvé »</Text></View>
        </View>
      </View>
      <View style={s.pied} fixed>
        <Text>SimTech-VO · {identite?.forme || 'Association loi 1901'} · {identite?.site || 'simtech-vo.fr'}</Text>
        <Text render={({ pageNumber, totalPages }) => `${devis ? `Annexe au devis ${devis} · ` : ''}${valide && decharge.valide_le ? `Texte validé le ${dateLongue(decharge.valide_le)}` : valide ? 'Texte validé' : 'Version de travail'} · page ${pageNumber} sur ${totalPages}`} />
      </View>
    </Page>
  );
}
