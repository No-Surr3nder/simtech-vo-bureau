import { convert, type SelecteurHtml } from 'html-to-text';

/**
 * Le texte d'un mail écrit en HTML, lisible comme on le lirait dans une messagerie : sans le texte
 * caché des lettres d'information (aperçu, filigrane), sans images, sans l'historique cité, les
 * titres en minuscules, les liens écrits « libellé <adresse> » (l'écran en fait des liens propres).
 * On garde ce texte, jamais le HTML.
 */
const CACHE = ['display:none', 'display: none', 'visibility:hidden', 'visibility: hidden', 'mso-hide:all', 'mso-hide: all',
  'max-height:0', 'max-height: 0', 'font-size:0', 'font-size: 0', 'opacity:0', 'opacity: 0'];

const SELECTEURS: SelecteurHtml[] = [
  { selector: 'img', format: 'skip' },
  { selector: 'a', options: { linkBrackets: ['<', '>'], hideLinkHrefIfSameAsText: true, noAnchorUrl: true } },
  ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((h) => ({ selector: h, options: { uppercase: false } })),
  // Les tableaux de mise en page : chaque ligne et chaque case à la ligne, jamais collées.
  { selector: 'table', format: 'block' },
  { selector: 'tr', format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
  { selector: 'td', format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
  { selector: 'th', format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
  ...CACHE.map((c) => ({ selector: `[style*="${c}" i]`, format: 'skip' })),
  { selector: '[class*="preheader" i]', format: 'skip' },
  { selector: '[hidden]', format: 'skip' },
  // L'historique cité (Gmail, Apple Mail, Outlook) : on lit le mail nouveau.
  { selector: '.gmail_quote', format: 'skip' },
  { selector: 'blockquote[type="cite" i]', format: 'skip' },
  { selector: '#divRplyFwdMsg', format: 'skip' },
];

/** Au-delà, on garde le texte fourni par le mail (rare : une lettre très lourde). */
const HTML_MAX = 600_000;

export function texteDepuisHtml(html: string): string {
  if (!html || html.length > HTML_MAX) return '';
  return convert(html, { wordwrap: false, selectors: SELECTEURS })
    .replace(/[͏­​-‏⁠﻿]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
