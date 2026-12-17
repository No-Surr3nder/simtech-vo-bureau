/**
 * Un dossier compressé (.zip) fait sans bibliothèque, dans le navigateur comme sur le serveur. Les fichiers sont
 * rangés tels quels (méthode « stockée ») : des PDF, déjà compressés, n'y perdraient rien. Noms en UTF-8.
 * Au plus 65 535 fichiers et 4 Go en tout (pas de ZIP64) : bien au-delà d'une année de pièces.
 */
export interface FichierZip { nom: string; donnees: Uint8Array; le?: Date }

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** Le contrôle CRC-32 (celui du format ZIP). */
export function crc32(donnees: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < donnees.length; i++) c = TABLE[(c ^ donnees[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Date et heure au format MS-DOS (à 2 secondes près), en heure locale comme le font les archiveurs. */
function dateDos(d: Date): { date: number; heure: number } {
  const annee = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  return {
    date: ((annee - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
    heure: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
  };
}

export function fabriquerZip(fichiers: FichierZip[], maintenant = new Date()): Uint8Array<ArrayBuffer> {
  if (fichiers.length > 0xffff) throw new Error('Trop de fichiers pour un ZIP simple');
  const encodeur = new TextEncoder();
  const morceaux: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let decalage = 0;
  const noms = new Set<string>();

  for (const f of fichiers) {
    if (noms.has(f.nom)) throw new Error(`Deux fichiers portent le même nom : ${f.nom}`);
    noms.add(f.nom);
    const nom = encodeur.encode(f.nom);
    const { date, heure } = dateDos(f.le ?? maintenant);
    const crc = crc32(f.donnees);
    const taille = f.donnees.length;

    const local = new Uint8Array(30 + nom.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);   // signature d'un fichier
    l.setUint16(4, 20, true);           // version nécessaire (2.0)
    l.setUint16(6, 0x0800, true);       // noms en UTF-8
    l.setUint16(8, 0, true);            // méthode : stockée
    l.setUint16(10, heure, true);
    l.setUint16(12, date, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, taille, true);      // taille compressée
    l.setUint32(22, taille, true);      // taille réelle
    l.setUint16(26, nom.length, true);
    l.setUint16(28, 0, true);
    local.set(nom, 30);

    const entree = new Uint8Array(46 + nom.length);
    const c = new DataView(entree.buffer);
    c.setUint32(0, 0x02014b50, true);   // signature du répertoire central
    c.setUint16(4, 20, true);           // fait par (2.0)
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, heure, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, taille, true);
    c.setUint32(24, taille, true);
    c.setUint16(28, nom.length, true);
    c.setUint32(42, decalage, true);    // où commence le fichier
    entree.set(nom, 46);

    morceaux.push(local, f.donnees);
    central.push(entree);
    decalage += local.length + taille;
    if (decalage > 0xffffffff) throw new Error('Archive trop grande pour un ZIP simple');
  }

  const tailleCentral = central.reduce((t, e) => t + e.length, 0);
  const fin = new Uint8Array(22);
  const v = new DataView(fin.buffer);
  v.setUint32(0, 0x06054b50, true);     // fin du répertoire central
  v.setUint16(8, fichiers.length, true);
  v.setUint16(10, fichiers.length, true);
  v.setUint32(12, tailleCentral, true);
  v.setUint32(16, decalage, true);

  const tout = new Uint8Array(decalage + tailleCentral + fin.length);
  let i = 0;
  for (const m of [...morceaux, ...central, fin]) { tout.set(m, i); i += m.length; }
  return tout;
}
