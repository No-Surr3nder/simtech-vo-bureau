import { Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { euros } from '@/lib/devis/calcul';
import { C } from './charte';
import { ajouterJours, dateCourte, dateLongue, typo } from './format';
import type { Identite } from './types';

const s = StyleSheet.create({
  page: { fontFamily: 'Inter', fontSize: 9, color: C.texte, backgroundColor: '#FFFFFF', paddingBottom: 50 },
  tete: { backgroundColor: C.nuit, color: '#FFFFFF', paddingTop: 18, paddingBottom: 15, paddingHorizontal: 34, borderBottomWidth: 4.5, borderBottomColor: C.orange, flexDirection: 'row', justifyContent: 'space-between', gap: 18 },
  sur: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8, letterSpacing: 0.8, color: C.orange, textTransform: 'uppercase' },
  titre: { fontWeight: 800, fontSize: 25, letterSpacing: -0.4, marginTop: 5, marginBottom: 5 },
  objet: { color: C.grisClair, fontSize: 10, lineHeight: 1.45, maxWidth: 330 },
  cartouche: { borderWidth: 1, borderColor: '#3F3F46', borderRadius: 4, alignSelf: 'flex-start', minWidth: 168 },
  cartLigne: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#3F3F46', paddingVertical: 4, paddingHorizontal: 8 },
  cartDerniere: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 8 },
  cartCle: { width: 64, fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 7, letterSpacing: 0.5, color: C.grisClair, textTransform: 'uppercase', paddingTop: 1 },
  cartValeur: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8.5 },
  cartBrouillon: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 8.5, color: C.orangeClair },
  corps: { paddingHorizontal: 34, paddingTop: 16 },
  parties: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  partie: { flex: 1, borderWidth: 1, borderColor: C.trait, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 10 },
  etiquette: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7, letterSpacing: 0.6, color: C.orangeFonce, textTransform: 'uppercase', marginBottom: 4 },
  nom: { fontSize: 10.5, fontWeight: 800, marginBottom: 2 },
  ligneTexte: { fontSize: 8.8, lineHeight: 1.45, color: C.corps },
  mono: { fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 7.8, color: C.gris, marginTop: 3 },
  formation: { flexDirection: 'row', borderLeftWidth: 3, borderLeftColor: C.orange, backgroundColor: C.alerte, paddingVertical: 6, paddingHorizontal: 9, marginBottom: 14, gap: 8 },
  table: { marginBottom: 4 },
  entete: { flexDirection: 'row', borderBottomWidth: 1.5, borderBottomColor: C.nuit, paddingBottom: 4, marginBottom: 2 },
  th: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 7, letterSpacing: 0.6, color: C.gris, textTransform: 'uppercase' },
  ligne: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.trait, paddingVertical: 7 },
  cDesignation: { flex: 1, paddingRight: 10 },
  cQuantite: { width: 112 },
  cPrix: { width: 74, textAlign: 'right' },
  cMontant: { width: 80, textAlign: 'right' },
  designation: { fontSize: 9.3, fontWeight: 600, lineHeight: 1.35 },
  precision: { fontSize: 8, color: C.gris, lineHeight: 1.4, marginTop: 2 },
  chiffre: { fontSize: 9, fontFamily: 'Inter', fontWeight: 600 },
  totaux: { alignSelf: 'flex-end', width: 236, marginTop: 6 },
  totalLigne: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  net: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderTopWidth: 1.5, borderTopColor: C.nuit, paddingTop: 6, marginTop: 3 },
  netTexte: { fontSize: 10, fontWeight: 800 },
  netMontant: { fontSize: 15, fontWeight: 800, letterSpacing: -0.2 },
  tva: { fontSize: 7.8, color: C.gris, textAlign: 'right', marginTop: 4, lineHeight: 1.4 },
  conditions: { marginTop: 16, marginBottom: 14 },
  condition: { fontSize: 8.5, lineHeight: 1.55, color: C.corps },
  trou: { backgroundColor: C.aCompleter, color: C.aCompleterTexte, fontWeight: 600 },
  signatures: { flexDirection: 'row', gap: 10 },
  signature: { flex: 1, height: 104, borderWidth: 1, borderColor: C.trait, borderTopWidth: 2.5, borderTopColor: C.nuit, borderRadius: 5, paddingVertical: 7, paddingHorizontal: 9 },
  aide: { fontSize: 7.5, color: C.gris, lineHeight: 1.4 },
  filigrane: { position: 'absolute', top: 395, left: 0, right: 0, textAlign: 'center', fontSize: 92, fontWeight: 800, color: C.nuit, opacity: 0.045, transform: 'rotate(-32deg)', letterSpacing: 5 },
  pied: { position: 'absolute', left: 34, right: 34, bottom: 18, borderTopWidth: 1.5, borderTopColor: C.nuit, paddingTop: 5, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.3, color: C.gris, gap: 12 },
});

const AC = '[à compléter]';
const Trou = ({ texte, vide = AC }: { texte?: string | null; vide?: string }) =>
  texte?.trim() ? <Text>{texte}</Text> : <Text style={s.trou}>{vide}</Text>;

export interface LignePdf { libelle: string; precision: string; quantite: string; prix: number | null; montant: number | null }
export interface ClientPdf {
  nom: string; service: string | null; adresse: string | null; codePostal: string | null; ville: string | null;
  siret: string | null; personnePublique: boolean;
}
export interface PropsPiece {
  /** Un devis (validité, signatures), une facture (échéance, virement) ou un avoir (la facture qu'il annule). */
  sorte?: 'devis' | 'facture' | 'avoir';
  numero: string | null;
  objet: string;
  /** Date d'émission (ou d'aujourd'hui pour un brouillon), AAAA-MM-JJ. */
  date: string;
  validiteJours: number;
  mentions: string | null;
  annexeDecharge: boolean;
  lignes: LignePdf[];
  total: number | null;
  identite: Identite | null;
  client: ClientPdf;
  /** « Du 21 au 23 janvier 2027 · Centre de secours, Exempleville », ou null si pas encore fixé. */
  formation: string | null;
  brouillon: boolean;
  /** Facture : échéance (AAAA-MM-JJ), devis d'origine, et pour Chorus Pro l'engagement et le code service. */
  echeance?: string | null;
  devisOrigine?: string | null;
  engagement?: string | null;
  codeService?: string | null;
  /** Avoir : la facture annulée (numéro, date d'émission) et le motif. Montants en négatif. */
  factureOrigine?: { numero: string | null; date: string | null } | null;
  motif?: string | null;
}

const siretLisible = (s: string) => s.replace(/\s/g, '').replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, '$1 $2 $3 $4');

const ibanLisible = (iban: string) => iban.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();

/** Un devis, une facture ou un avoir, page 1. Ce qui manque sort en jaune « [à compléter] » : rien n'est inventé. */
export function PagePiece(p: PropsPiece) {
  const avoir = p.sorte === 'avoir';
  const facture = p.sorte === 'facture';
  const sansSignature = facture || avoir;
  const id = p.identite;
  const c = p.client;
  const valableJusquau = ajouterJours(p.date, p.validiteJours);
  const titre = avoir ? 'Avoir' : facture ? 'Facture' : 'Devis';
  const origine = p.factureOrigine;
  const ville = (cp?: string | null, v?: string | null) => [cp, v].filter((x) => x?.trim()).join(' ');
  const delai = id?.conditions_paiement.delai_jours ?? 30;

  return (
    <Page size="A4" style={s.page}>
      {p.brouillon && <Text style={s.filigrane} fixed>BROUILLON</Text>}
      <View style={s.tete}>
        <View style={{ flex: 1 }}>
          <Text style={s.sur}>SimTech-VO · {id?.forme || 'Association loi 1901'}</Text>
          <Text style={s.titre}>{titre}</Text>
          <Text style={s.objet}>{p.objet}</Text>
        </View>
        <View style={s.cartouche}>
          <View style={s.cartLigne}><Text style={s.cartCle}>Numéro</Text><Text style={p.numero ? s.cartValeur : s.cartBrouillon}>{p.numero ?? 'BROUILLON'}</Text></View>
          <View style={s.cartLigne}><Text style={s.cartCle}>Date</Text><Text style={s.cartValeur}>{dateCourte(p.date)}</Text></View>
          {avoir
            ? <View style={s.cartDerniere}><Text style={s.cartCle}>Facture</Text><Text style={s.cartValeur}>{origine?.numero ?? '—'}</Text></View>
            : facture
            ? <View style={s.cartDerniere}><Text style={s.cartCle}>Échéance</Text><Text style={p.echeance ? s.cartValeur : s.cartBrouillon}>{p.echeance ? dateCourte(p.echeance) : 'À LA VALIDATION'}</Text></View>
            : <View style={s.cartDerniere}><Text style={s.cartCle}>Valable au</Text><Text style={s.cartValeur}>{dateCourte(valableJusquau)}</Text></View>}
        </View>
      </View>

      <View style={s.corps}>
        <View style={s.parties}>
          <View style={s.partie}>
            <Text style={s.etiquette}>De</Text>
            <Text style={s.nom}>{id?.nom_legal || id?.nom || 'SimTech-VO'}</Text>
            <Text style={s.ligneTexte}><Trou texte={id?.siege.adresse} />{'\n'}<Trou texte={ville(id?.siege.code_postal, id?.siege.ville)} /></Text>
            <Text style={s.ligneTexte}>{[id?.email, id?.telephone].filter((x) => x?.trim()).join(' · ')}</Text>
            <Text style={s.mono}>RNA <Trou texte={id?.rna} /> · SIRET <Trou texte={id?.siret ? siretLisible(id.siret) : null} /></Text>
          </View>
          <View style={s.partie}>
            <Text style={s.etiquette}>Pour</Text>
            <Text style={s.nom}>{c.nom}</Text>
            {c.service ? <Text style={s.ligneTexte}>{c.service}</Text> : null}
            <Text style={s.ligneTexte}><Trou texte={c.adresse} />{'\n'}<Trou texte={ville(c.codePostal, c.ville)} /></Text>
            {(c.siret || c.personnePublique) && <Text style={s.mono}>SIRET <Trou texte={c.siret ? siretLisible(c.siret) : null} /></Text>}
            {facture && p.codeService ? <Text style={s.mono}>Code service {p.codeService}</Text> : null}
            {facture && p.engagement ? <Text style={s.mono}>N° d’engagement {p.engagement}</Text> : null}
          </View>
        </View>

        <View style={s.formation}>
          <Text style={[s.etiquette, { marginBottom: 0, paddingTop: 1.5 }]}>{avoir ? 'Motif' : facture ? 'Prestation' : 'Formation'}</Text>
          <Text style={[s.ligneTexte, { flex: 1, color: C.texte, fontWeight: 600 }]}>
            {avoir
              ? typo(p.motif ?? '')
              : facture ? (p.formation ? `Réalisée : ${p.formation}` : <Text style={s.trou}>[dates de la prestation]</Text>) : p.formation ?? 'Dates et lieu à convenir ensemble.'}
          </Text>
        </View>

        <View style={s.table}>
          <View style={s.entete} fixed>
            <Text style={[s.th, s.cDesignation]}>Désignation</Text>
            <Text style={[s.th, s.cQuantite]}>Quantité</Text>
            <Text style={[s.th, s.cPrix]}>Prix unitaire</Text>
            <Text style={[s.th, s.cMontant]}>Montant</Text>
          </View>
          {p.lignes.map((l, i) => (
            <View key={i} style={s.ligne} wrap={false}>
              <View style={s.cDesignation}>
                <Text style={s.designation}>{l.libelle}</Text>
                {l.precision ? <Text style={s.precision}>{l.precision}</Text> : null}
              </View>
              <Text style={[s.ligneTexte, s.cQuantite]}>{l.quantite}</Text>
              <Text style={[s.chiffre, s.cPrix]}>{l.prix === null ? <Text style={s.trou}>{AC}</Text> : euros(l.prix)}</Text>
              <Text style={[s.chiffre, s.cMontant]}>{l.montant === null ? <Text style={s.trou}>{AC}</Text> : euros(l.montant)}</Text>
            </View>
          ))}
        </View>

        <View style={s.totaux} wrap={false}>
          <View style={s.net}>
            <Text style={s.netTexte}>{avoir ? 'Montant de l’avoir' : 'Net à payer'}</Text>
            <Text style={s.netMontant}>{p.total === null ? <Text style={s.trou}>{AC}</Text> : euros(p.total)}</Text>
          </View>
          <Text style={s.tva}>{id?.tva.mention?.trim() ? typo(id.tva.mention) : <Text style={s.trou}>[mention TVA à valider]</Text>}</Text>
        </View>

        <View style={s.conditions} wrap={false}>
          <Text style={s.etiquette}>{avoir ? 'Effet' : facture ? 'Règlement' : 'Conditions'}</Text>
          {avoir ? (
            <>
              <Text style={s.condition}>
                Cet avoir annule en entier la facture {origine?.numero ?? ''}{origine?.date ? ` du ${dateLongue(origine.date)}` : ''}, qui n’est plus à payer.
              </Text>
              <Text style={s.condition}>Si elle a déjà été réglée, ce montant vous est remboursé.</Text>
            </>
          ) : facture ? (
            <>
              <Text style={s.condition}>
                À régler {p.echeance ? `au plus tard le ${dateLongue(p.echeance)}` : `à ${delai} jours`}, par virement{c.personnePublique ? ' (facture déposée sur Chorus Pro)' : ''}.
              </Text>
              <Text style={[s.condition, { fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 8, color: C.texte }]}>
                {id?.banque.titulaire?.trim() ? `${id.banque.titulaire} · ` : ''}IBAN <Trou texte={id?.banque.iban ? ibanLisible(id.banque.iban) : null} /> · BIC <Trou texte={id?.banque.bic} />
              </Text>
              <Text style={s.condition}>
                Pas d’escompte pour paiement anticipé.{id?.conditions_paiement.penalites?.trim() ? ` ${typo(id.conditions_paiement.penalites)}` : ''}
              </Text>
              {p.devisOrigine ? <Text style={s.condition}>D’après le devis {p.devisOrigine}, accepté.</Text> : null}
            </>
          ) : (
            <>
              <Text style={s.condition}>Devis valable {p.validiteJours} jours, jusqu’au {dateLongue(valableJusquau)}.</Text>
              <Text style={s.condition}>
                Paiement à {delai} jours à réception de la facture{c.personnePublique ? ', déposée sur Chorus Pro' : ''}.
                {id?.conditions_paiement.penalites?.trim() ? ` ${typo(id.conditions_paiement.penalites)}` : ''}
              </Text>
            </>
          )}
          {!avoir && p.mentions?.trim() ? <Text style={[s.condition, { marginTop: 3 }]}>{p.mentions}</Text> : null}
          {!facture && p.annexeDecharge && <Text style={[s.condition, { marginTop: 3, fontWeight: 600, color: C.texte }]}>Annexe : décharge de responsabilité pour les exercices (page 2), à signer avec le devis.</Text>}
        </View>

        {!sansSignature && <View style={s.signatures} wrap={false}>
          <View style={s.signature}>
            <Text style={s.etiquette}>Bon pour accord du client</Text>
            <Text style={s.aide}>Date, nom, qualité, signature et cachet,{'\n'}précédés de la mention « Bon pour accord »</Text>
          </View>
          <View style={s.signature}>
            <Text style={s.etiquette}>Pour SimTech-VO</Text>
            <Text style={s.aide}>{id?.representant.nom?.trim() ? `${id.representant.nom}, ${id.representant.qualite || 'représentant'}` : 'Nom, qualité et signature'}</Text>
          </View>
        </View>}
      </View>

      <View style={s.pied} fixed>
        <Text style={{ flex: 1 }}>{[id?.nom_legal || 'SimTech-VO', id?.forme, id?.rna && `RNA ${id.rna}`, id?.siret && `SIRET ${siretLisible(id.siret)}`].filter(Boolean).join(' · ')}</Text>
        <Text render={({ pageNumber, totalPages }) => `${p.numero ? `${titre} ${p.numero}` : `${titre} en brouillon`} · page ${pageNumber} sur ${totalPages}`} />
      </View>
    </Page>
  );
}
