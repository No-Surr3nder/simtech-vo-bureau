import type { Source } from './types';

/**
 * Les sources d'une réponse : chaque élément lu par un outil reçoit un repère (S1, S2…) que
 * l'assistant cite. Un même lien garde le même repère.
 */
export class Registre {
  private sources: Source[] = [];

  ajouter(s: Omit<Source, 'id'>): string {
    const deja = this.sources.find((x) => x.lien === s.lien && x.titre === s.titre);
    if (deja) return deja.id;
    if (!s.lien.startsWith('/') || s.lien.startsWith('//')) throw new Error('Une source mène toujours à une page de l’appli');
    const id = `S${this.sources.length + 1}`;
    this.sources.push({ ...s, id });
    return id;
  }

  toutes(): Source[] {
    return [...this.sources];
  }

  get nombre(): number {
    return this.sources.length;
  }
}
