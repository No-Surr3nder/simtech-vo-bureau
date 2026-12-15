const OCTETS = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** « 830 Ko », « 12,4 Mo ». */
export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${OCTETS.format(octets / (1024 * 1024))} Mo`;
}

const extension = (nom: string) => (/\.([a-z0-9]{1,6})$/i.exec(nom)?.[1] ?? '').toLowerCase();

/** La sorte de fichier, en mots : « PowerPoint », « PDF », « Vidéo »… */
export function sorteFichier(nom: string, type: string | null): string {
  const ext = extension(nom);
  if (ext === 'pdf' || type === 'application/pdf') return 'PDF';
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext) || type?.includes('presentation') || type?.includes('powerpoint')) return 'Diaporama';
  if (['doc', 'docx', 'odt', 'pages'].includes(ext) || type?.includes('wordprocessing') || type === 'application/msword') return 'Document';
  if (['xls', 'xlsx', 'ods', 'numbers', 'csv'].includes(ext) || type?.includes('spreadsheet')) return 'Tableur';
  if (type?.startsWith('video/') || ['mp4', 'mov', 'm4v', 'webm'].includes(ext)) return 'Vidéo';
  if (type?.startsWith('image/') || ['jpg', 'jpeg', 'png', 'heic', 'webp'].includes(ext)) return 'Image';
  if (type?.startsWith('audio/')) return 'Audio';
  return ext ? ext.toUpperCase() : 'Fichier';
}

/** Un titre de départ à partir du nom du fichier : « Cours VO niveau 1 » pour « cours_VO-niveau-1.pptx ». */
export function titreDepuisNom(nom: string): string {
  const sans = nom.replace(/\.[a-z0-9]{1,6}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (sans.charAt(0).toUpperCase() + sans.slice(1)).slice(0, 160);
}

/** Le nom rangé dans le tiroir : sans accents ni espaces, l'extension gardée (180 caractères au plus). */
export function nomPropre(nom: string): string {
  const ext = extension(nom);
  const base = nom.replace(/\.[a-z0-9]{1,6}$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 170) || 'support';
  return ext ? `${base}.${ext}` : base;
}

/** Le PDF s'ouvre dans le navigateur ; le reste se télécharge (ou s'ouvre dans l'appli du téléphone). */
export const sOuvreDansLeNavigateur = (nom: string, type: string | null) => sorteFichier(nom, type) === 'PDF' || Boolean(type?.startsWith('image/'));
