import { PageBeta } from '@/components/beta/PageBeta';
import type { Invitation, Retour, Testeur } from '@/lib/beta/types';

const INVITATIONS: Invitation[] = [{ id: '00000000-0000-4000-8000-000000000001', token: 'x', label: 'Marie Exemple', email: 'marie@exemple.fr', duration_days: 15, created_at: '2026-12-14T10:00:00Z', expires_at: '2026-12-21T10:00:00Z', used_by: null, used_at: null }];
const TESTEURS: Testeur[] = [
  { id: '00000000-0000-4000-8000-0000000000a1', nom: 'Paul Exemple', email: 'paul@exemple.fr', sdis: 'SDIS 00', cis: 'CIS Exemple', beta_until: '2026-12-28T10:00:00Z' },
  { id: '00000000-0000-4000-8000-0000000000a2', nom: 'Luc Essai', email: 'luc@exemple.fr', sdis: 'SDIS 01', cis: '', beta_until: '2026-12-17T10:00:00Z' },
  { id: '00000000-0000-4000-8000-0000000000a3', nom: 'Anne Test', email: 'anne@exemple.fr', sdis: 'SDIS 02', cis: '', beta_until: '2026-11-30T10:00:00Z' },
];
const RETOURS: Retour[] = [{ id: 'r1', user_id: '00000000-0000-4000-8000-0000000000a1', created_at: '2026-12-13T10:00:00Z', rating: 4, tested: ['missions', 'libre'], realism: 'plutot', ease: 'facile', blockers: ['ventilateur'], would_use: 'oui', wants_training: true, message: 'Très parlant pour les jeunes. Le réglage du ventilateur mériterait une aide.' }];

export default function Apercu() {
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Bêta SimFlow</h1>
      <PageBeta invitations={INVITATIONS} testeurs={TESTEURS} retours={RETOURS} maintenant={new Date('2026-12-15T12:00:00Z')} />
    </div>
  );
}
