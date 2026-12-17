import { Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { Bilan, Resultat } from '@/lib/compta/etats';
import type { Poste } from '@/lib/compta/types';
import { euros } from '@/lib/devis/calcul';
import { C } from './charte';
import { dateLongue } from './format';
import type { Identite } from './types';

const s = StyleSheet.create({
  page: { fontFamily: 'Inter', fontSize: 9, color: C.texte, backgroundColor: '#FFFFFF', paddingBottom: 52 },
  tete: { backgroundColor: C.nuit, color: '#FFFFFF', paddingTop: 20, paddingBottom: 16, paddingHorizontal: 34, borderBottomWidth: 4.5, borderBottomColor: C.orange },
  sur: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8, letterSpacing: 0.8, color: C.orange, textTransform: 'uppercase' },
  titre: { fontWeight: 800, fontSize: 25, letterSpacing: -0.4, marginTop: 5 },
  sousTitre: { color: C.grisClair, fontSize: 10, marginTop: 4, lineHeight: 1.45 },
  corps: { paddingHorizontal: 34, paddingTop: 16 },
  chiffres: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chiffre: { flex: 1, borderWidth: 1, borderColor: C.trait, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 10 },
  chiffreCle: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7, letterSpacing: 0.6, color: C.gris, textTransform: 'uppercase' },
  chiffreValeur: { fontSize: 15, fontWeight: 800, letterSpacing: -0.2, marginTop: 3 },
  section: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7.5, letterSpacing: 0.7, color: C.orangeFonce, textTransform: 'uppercase', marginTop: 6, marginBottom: 6 },
  colonnes: { flexDirection: 'row', gap: 14, marginBottom: 10 },
  colonne: { flex: 1 },
  entete: { flexDirection: 'row', borderBottomWidth: 1.5, borderBottomColor: C.nuit, paddingBottom: 3, marginBottom: 1 },
  th: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7, letterSpacing: 0.5, color: C.gris, textTransform: 'uppercase' },
  ligne: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.trait, paddingVertical: 4.5 },
  compte: { width: 38, fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 7.5, color: C.gris, paddingTop: 1 },
  libelle: { flex: 1, paddingRight: 6, fontSize: 8.6, lineHeight: 1.3 },
  montant: { width: 74, textAlign: 'right', fontSize: 8.6, fontWeight: 600 },
  total: { flexDirection: 'row', paddingVertical: 5, borderTopWidth: 1.5, borderTopColor: C.nuit, marginTop: 1 },
  totalTexte: { flex: 1, fontSize: 9, fontWeight: 800 },
  totalMontant: { width: 90, textAlign: 'right', fontSize: 9, fontWeight: 800 },
  vide: { fontSize: 8.4, color: C.gris, paddingVertical: 5 },
  activite: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: C.trait, borderRadius: 6, marginBottom: 10 },
  fait: { width: '50%', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: C.trait },
  faitTexte: { fontSize: 8.6, color: C.corps },
  faitValeur: { fontSize: 8.6, fontWeight: 700 },
  note: { fontSize: 7.8, color: C.gris, lineHeight: 1.5, marginTop: 4 },
  encart: { borderLeftWidth: 3, borderLeftColor: C.orange, backgroundColor: C.alerte, paddingVertical: 6, paddingHorizontal: 9, marginBottom: 12 },
  encartTexte: { fontSize: 8.5, lineHeight: 1.45, color: C.corps },
  pied: { position: 'absolute', left: 34, right: 34, bottom: 18, borderTopWidth: 1.5, borderTopColor: C.nuit, paddingTop: 5, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.3, color: C.gris, gap: 12 },
});

export interface PropsBilanAg {
  identite: Identite | null;
  annee: number;
  /** Exercice clos (AAAA-MM-JJ), ou null : chiffres arrêtés au jour d'établissement. */
  closLe: string | null;
  etabliLe: string;
  resultat: Resultat;
  bilan: Bilan;
  chiffres: { banque: number; aEncaisser: number; duAuxMembres: number; dons: number };
  activite: { factures: number; facture: number; avoirs: number; avoirsMontant: number; devis: number; devisMontant: number };
}

function Tableau({ titre, postes, total, libelleTotal }: { titre: string; postes: Poste[]; total: number; libelleTotal: string }) {
  return (
    <View style={s.colonne} wrap={false}>
      <View style={s.entete}><Text style={[s.th, { flex: 1 }]}>{titre}</Text><Text style={[s.th, { width: 74, textAlign: 'right' }]}>Montant</Text></View>
      {postes.length === 0 && <Text style={s.vide}>Rien sur l’exercice.</Text>}
      {postes.map((p) => (
        <View key={`${p.compte}-${p.libelle}`} style={s.ligne}>
          <Text style={s.compte}>{p.compte}</Text>
          <Text style={s.libelle}>{p.libelle}</Text>
          <Text style={s.montant}>{euros(p.montant)}</Text>
        </View>
      ))}
      <View style={s.total}><Text style={s.totalTexte}>{libelleTotal}</Text><Text style={s.totalMontant}>{euros(total)}</Text></View>
    </View>
  );
}

/** Le rapport financier présenté à l'assemblée générale : l'essentiel, le compte de résultat, le bilan, l'activité. */
export function PageBilanAg(p: PropsBilanAg) {
  const nom = p.identite?.nom_legal?.trim() || p.identite?.nom?.trim() || 'SimTech-VO';
  const r = p.resultat;
  const excedent = r.resultat >= 0;
  const arrete = p.closLe ? `Exercice clos le ${dateLongue(p.closLe)}` : `Exercice en cours : chiffres arrêtés au ${dateLongue(p.etabliLe)}`;
  const legal = [p.identite?.rna && `RNA ${p.identite.rna}`, p.identite?.siret && `SIRET ${p.identite.siret}`].filter(Boolean).join(' · ');
  return (
    <Page size="A4" style={s.page}>
      <View style={s.tete}>
        <Text style={s.sur}>Rapport financier · assemblée générale</Text>
        <Text style={s.titre}>Comptes de l’exercice {p.annee}</Text>
        <Text style={s.sousTitre}>{nom} · du 1er janvier au 31 décembre {p.annee}{'\n'}{arrete}</Text>
      </View>

      <View style={s.corps}>
        <View style={s.chiffres}>
          <View style={s.chiffre}><Text style={s.chiffreCle}>Produits</Text><Text style={s.chiffreValeur}>{euros(r.totalProduits)}</Text></View>
          <View style={s.chiffre}><Text style={s.chiffreCle}>Charges</Text><Text style={s.chiffreValeur}>{euros(r.totalCharges)}</Text></View>
          <View style={[s.chiffre, { borderColor: excedent ? C.trait : C.orange }]}>
            <Text style={s.chiffreCle}>{excedent ? 'Excédent' : 'Déficit'}</Text><Text style={s.chiffreValeur}>{euros(r.resultat)}</Text>
          </View>
          <View style={s.chiffre}><Text style={s.chiffreCle}>Banque</Text><Text style={s.chiffreValeur}>{euros(p.chiffres.banque)}</Text></View>
        </View>

        {!p.closLe && (
          <View style={s.encart}><Text style={s.encartTexte}>Document de travail : l’exercice n’est pas clos. Les chiffres peuvent encore bouger (factures à venir, frais à rembourser, rapprochement de la banque).</Text></View>
        )}

        <Text style={s.section}>Compte de résultat</Text>
        <View style={s.colonnes}>
          <Tableau titre="Charges" postes={r.charges} total={r.totalCharges} libelleTotal="Total des charges" />
          <Tableau titre="Produits" postes={r.produits} total={r.totalProduits} libelleTotal="Total des produits" />
        </View>

        <Text style={s.section}>Bilan simplifié au {p.closLe ? `31 décembre ${p.annee}` : dateLongue(p.etabliLe)}</Text>
        <View style={s.colonnes}>
          <Tableau titre="Actif · ce que l’asso a" postes={p.bilan.actif} total={p.bilan.totalActif} libelleTotal="Total de l’actif" />
          <Tableau titre="Passif · d’où ça vient" postes={p.bilan.passif} total={p.bilan.totalPassif} libelleTotal="Total du passif" />
        </View>

        <Text style={s.section}>L’activité de l’année</Text>
        <View style={s.activite} wrap={false}>
          <View style={s.fait}><Text style={s.faitTexte}>Factures émises</Text><Text style={s.faitValeur}>{p.activite.factures} · {euros(p.activite.facture)}</Text></View>
          <View style={s.fait}><Text style={s.faitTexte}>Avoirs (factures annulées)</Text><Text style={s.faitValeur}>{p.activite.avoirs} · {euros(Math.abs(p.activite.avoirsMontant))}</Text></View>
          <View style={s.fait}><Text style={s.faitTexte}>Devis émis</Text><Text style={s.faitValeur}>{p.activite.devis} · {euros(p.activite.devisMontant)}</Text></View>
          <View style={s.fait}><Text style={s.faitTexte}>Dons reçus (dont frais laissés)</Text><Text style={s.faitValeur}>{euros(p.chiffres.dons)}</Text></View>
          <View style={[s.fait, { borderBottomWidth: 0 }]}><Text style={s.faitTexte}>Reste à encaisser (clients)</Text><Text style={s.faitValeur}>{euros(p.chiffres.aEncaisser)}</Text></View>
          <View style={[s.fait, { borderBottomWidth: 0 }]}><Text style={s.faitTexte}>Dû aux membres (frais)</Text><Text style={s.faitValeur}>{euros(p.chiffres.duAuxMembres)}</Text></View>
        </View>

        <Text style={s.note}>
          Comptes tenus en partie double par l’appli Bureau, selon le plan comptable des associations, à partir des pièces de l’année
          (factures, avoirs, frais, dépenses, mouvements de la banque). TVA non applicable. À faire valider par le comptable,
          puis à soumettre à l’approbation de l’assemblée générale.
        </Text>
      </View>

      <View style={s.pied} fixed>
        <Text>{nom}{legal ? ` · ${legal}` : ''}</Text>
        <Text render={({ pageNumber, totalPages }) => `Établi le ${dateLongue(p.etabliLe)} · page ${pageNumber}/${totalPages}`} />
      </View>
    </Page>
  );
}
