/** Couleurs de la charte SimTech-VO (simtech-vo-asso/charte/charte.mjs) : les documents A4 de l'asso. */
export const C = {
  nuit: '#18181B',
  papier: '#F4F3EF',
  orange: '#F97316',
  orangeFonce: '#C2410C',
  orangeClair: '#FB923C',
  texte: '#18181B',
  corps: '#3F3F46',
  gris: '#52525B',
  grisClair: '#A1A1AA',
  trait: '#E4E4E7',
  alerte: '#FFF7ED',
  aCompleter: '#FEF3C7',
  aCompleterTexte: '#78350F',
};

/** Les morceaux d'un texte à trous : « … auprès de {assureur} … » → texte, trou rempli ou à compléter. */
export function morceaux(texte: string, valeurs: Record<string, string | null | undefined>): { texte: string; trou: boolean }[] {
  return texte.split(/(\{[a-z_]+\})/).filter(Boolean).map((m) => {
    const cle = m.match(/^\{([a-z_]+)\}$/)?.[1];
    if (!cle) return { texte: m, trou: false };
    const v = valeurs[cle]?.trim();
    return v ? { texte: v, trou: false } : { texte: '[à compléter]', trou: true };
  });
}
