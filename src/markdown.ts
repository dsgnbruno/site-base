import MarkdownIt from 'markdown-it';

const ESQUEMAS_PERMITIDOS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** Só http(s), mailto, tel, relativos e âncoras (#). Qualquer outro esquema (javascript:, data:, vbscript:...) é recusado. */
export function urlPermitida(url: string): boolean {
  const limpa = url.replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  const m = /^([a-z][a-z0-9+.-]*:)/.exec(limpa);
  if (!m) return true;
  return ESQUEMAS_PERMITIDOS.has(m[1]);
}

function ehExterno(url: string): boolean {
  return /^(https?:)?\/\//i.test(url.replace(/[\u0000- ]/g, ''));
}

const md = new MarkdownIt({ html: false, linkify: true, typographer: true });
md.validateLink = urlPermitida;

const abrirLink = md.renderer.rules.link_open;
md.renderer.rules.link_open = (tokens, i, opcoes, env, self) => {
  const href = tokens[i].attrGet('href') ?? '';
  if (ehExterno(href)) {
    tokens[i].attrSet('rel', 'noopener');
    tokens[i].attrSet('target', '_blank');
  }
  return abrirLink ? abrirLink(tokens, i, opcoes, env, self) : self.renderToken(tokens, i, opcoes);
};

export function renderizarMarkdown(texto: string): string {
  return md.render(texto ?? '');
}
