import { describe, expect, it } from 'vitest';
import { crc32, fabriquerZip } from './zip';

const lire = (z: Uint8Array) => new DataView(z.buffer, z.byteOffset, z.byteLength);

describe('dossier compressé (.zip)', () => {
  it('calcule le CRC-32 du format ZIP', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('range les fichiers tels quels, noms en UTF-8, avec le répertoire central', () => {
    const contenu = new TextEncoder().encode('%PDF-1.4 essai');
    const z = fabriquerZip([{ nom: 'Factures/F-2026-001 Été.pdf', donnees: contenu }, { nom: 'LISEZMOI.txt', donnees: new Uint8Array([1, 2]) }], new Date(2026, 11, 17, 10, 30, 12));
    const v = lire(z);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint16(6, true) & 0x0800).toBe(0x0800);
    expect(v.getUint16(8, true)).toBe(0);
    expect(v.getUint32(14, true)).toBe(crc32(contenu));
    const nom = new TextDecoder().decode(z.subarray(30, 30 + v.getUint16(26, true)));
    expect(nom).toBe('Factures/F-2026-001 Été.pdf');
    const fin = z.length - 22;
    expect(v.getUint32(fin, true)).toBe(0x06054b50);
    expect(v.getUint16(fin + 10, true)).toBe(2);
    const debutCentral = v.getUint32(fin + 16, true);
    expect(v.getUint32(debutCentral, true)).toBe(0x02014b50);
    expect(debutCentral + v.getUint32(fin + 12, true)).toBe(fin);
  });

  it('refuse deux fichiers du même nom', () => {
    const f = { nom: 'a.pdf', donnees: new Uint8Array([1]) };
    expect(() => fabriquerZip([f, f])).toThrow(/même nom/);
  });
});
