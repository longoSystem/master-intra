import sanitizeHtml from 'sanitize-html';

/**
 * Allowlist do HTML rico (RF-GER-08). TipTap roda só no frontend; o backend aceita apenas
 * estas tags/atributos — `script`, `style`, `iframe` e qualquer `on*` são descartados.
 */
const OPCOES: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'code', 'pre', 'blockquote',
    'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'img',
  ],
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], ol: ['start'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https'] },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }),
  },
};

export function sanitizarHtml(html: string): string {
  return sanitizeHtml(html, OPCOES);
}
