import { origemDoSite, urlAbsoluta } from './seo.ts';
import type { SitePublicado } from './tipos.ts';

function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** sitemap.xml: início, conteúdos publicados, `/blog` (se há posts) e `extras` (páginas personalizadas do código do site). */
export function gerarSitemap(sp: SitePublicado, extras: string[] = []): string {
  if (!origemDoSite(sp.site)) throw new Error('Site sem domínio: defina o domínio do site no painel antes de construir.');
  const removidos = new Set(sp.removidos.map((s) => s.replace(/^\/+|\/+$/g, '')));
  const vistos = new Set<string>();
  const itens: { loc: string; lastmod?: string }[] = [];
  const add = (caminho: string, data?: string | null) => {
    const loc = urlAbsoluta(sp.site, caminho) || urlAbsoluta(sp.site, '/');
    const chave = loc.replace(/\/+$/, '') || loc;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    itens.push({ loc: caminho === '/' || caminho === '' ? `${origemDoSite(sp.site)}/` : loc, lastmod: data ? data.slice(0, 10) : undefined });
  };
  add('/');
  for (const x of extras) add(x);
  for (const c of sp.conteudos) {
    if (removidos.has(c.slug)) continue;
    add(c.slug, c.atualizado_em ?? c.publicado_em);
  }
  if (sp.conteudos.some((c) => c.tipo === 'post' && !removidos.has(c.slug))) add('/blog');
  const linhas = itens.map(
    (i) => `  <url><loc>${esc(i.loc)}</loc>${i.lastmod ? `<lastmod>${i.lastmod}</lastmod>` : ''}</url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join('\n')}\n</urlset>\n`;
}
