import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Messages' };

export default function Messages() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis une discussion.</p>
      <p className="text-doux">« Général » pour tout le bureau, ou une discussion avec quelques personnes.</p>
    </div>
  );
}
