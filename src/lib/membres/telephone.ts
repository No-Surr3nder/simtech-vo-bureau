/** « 06 12 34 56 78 » → « tel:+33612345678 » ; null si ce n'est pas un numéro lisible. */
export function lienTelephone(numero: string | null): string | null {
  if (!numero) return null;
  const chiffres = numero.replace(/[\s.]/g, '');
  if (/^0\d{9}$/.test(chiffres)) return `tel:+33${chiffres.slice(1)}`;
  if (/^\+\d{6,15}$/.test(chiffres)) return `tel:${chiffres}`;
  return null;
}

/** Un numéro tapé n'importe comment, écrit proprement : « 06 12 34 56 78 ». Vide → null. */
export function telephonePropre(texte: string): string | null | undefined {
  const t = texte.trim();
  if (!t) return null;
  const chiffres = t.replace(/[\s.\-()]/g, '');
  if (/^0\d{9}$/.test(chiffres)) return chiffres.replace(/(\d{2})(?=\d)/g, '$1 ');
  if (/^\+33\d{9}$/.test(chiffres)) return `+33 ${chiffres.slice(3).replace(/(\d)(\d{2})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4 $5')}`;
  if (/^\+\d{6,15}$/.test(chiffres)) return chiffres;
  return undefined;
}
