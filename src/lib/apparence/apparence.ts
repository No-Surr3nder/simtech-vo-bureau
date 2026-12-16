/**
 * Clair, sombre, ou comme l'appareil. Retenu sur chaque appareil (un cookie, lu avant l'affichage :
 * pas d'éclair blanc). Ce n'est qu'une préférence : rien de personnel.
 */
export const APPARENCES = ['auto', 'clair', 'sombre'] as const;
export type Apparence = (typeof APPARENCES)[number];

export const COOKIE_APPARENCE = 'apparence';
/** La couleur de la barre du téléphone, accordée au fond de l'appli. */
export const COULEUR_BARRE = { clair: '#f5f5f7', sombre: '#000000' } as const;

export function lireApparence(valeur: string | undefined | null): Apparence {
  return valeur === 'clair' || valeur === 'sombre' ? valeur : 'auto';
}

/**
 * Le script joué dans <head>, avant l'affichage : il pose le thème choisi sur la page, et accorde la
 * barre du téléphone une fois la page lue. Aucune donnée extérieure n'y entre.
 */
export const SCRIPT_APPARENCE = `(function(){try{var m=document.cookie.match(/(?:^|;\\s*)${COOKIE_APPARENCE}=(clair|sombre)/);if(!m)return;var t=m[1];document.documentElement.setAttribute('data-theme',t);document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(e){e.setAttribute('content',t==='sombre'?'${COULEUR_BARRE.sombre}':'${COULEUR_BARRE.clair}');e.removeAttribute('media');});});}catch(e){}})();`;
