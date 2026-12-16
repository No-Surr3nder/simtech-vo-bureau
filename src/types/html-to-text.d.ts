/** html-to-text (arrivé avec mailparser) : seule la fonction dont le relevé se sert. */
declare module 'html-to-text' {
  export interface SelecteurHtml { selector: string; format?: string; options?: Record<string, unknown> }
  export function convert(html: string, options?: { wordwrap?: number | false; selectors?: SelecteurHtml[]; limits?: Record<string, unknown> }): string;
}
