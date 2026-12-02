import type { Conteudo, SitePublicado, TipoConteudo } from './tipos.ts';

export const POSTS_POR_PAGINA = 12;

type Caminho = { params: { slug: string }; props: { conteudo: Conteudo } };

/** Um caminho por conteúdo publicado que não é página personalizada (essas vivem no código do site); `tipos` restringe. */
export function caminhosEstaticos(sp: SitePublicado, tipos?: TipoConteudo[]): Caminho[] {
  return sp.conteudos
    .filter((c) => !c.personalizada && (!tipos || tipos.includes(c.tipo)))
    .map((c) => ({ params: { slug: c.slug }, props: { conteudo: c } }));
}

/** Rota `[...slug]`: só institucional e serviço local (os posts têm as rotas do blog). */
export function caminhosConteudo(sp: SitePublicado): Caminho[] {
  const caminhos = caminhosEstaticos(sp, ['institucional', 'servico_local']);
  for (const c of caminhos) {
    if (/^(blog|capas)(\/|$)|^410$/.test(c.params.slug)) {
      throw new Error(`Endereço reservado pela base do site: "${c.params.slug}" (blog, blog/..., capas/... e 410). Troque o endereço no painel.`);
    }
  }
  return caminhos;
}

/** Rota `blog/[...slug]`: o slug do post no banco é `blog/{x}`; o parâmetro da rota é só `{x}`. */
export function caminhosPosts(sp: SitePublicado): Caminho[] {
  return caminhosEstaticos(sp, ['post']).map((c) => {
    if (!c.params.slug.startsWith('blog/')) {
      throw new Error(`Post com endereço fora de blog/: "${c.params.slug}". Corrija o endereço no painel.`);
    }
    if (/^blog\/pagina(\/|$)/.test(c.params.slug)) {
      throw new Error(`Post com endereço reservado: "${c.params.slug}" colide com a paginação do blog (blog/pagina/N). Troque o endereço no painel.`);
    }
    return { params: { slug: c.params.slug.slice('blog/'.length) }, props: c.props };
  });
}

/** Rota `capas/[...slug].png`: conteúdos sem `capa_url` recebem uma capa gerada. */
export function caminhosCapas(sp: SitePublicado): Caminho[] {
  return sp.conteudos.filter((c) => !c.capa_url).map((c) => ({ params: { slug: c.slug }, props: { conteudo: c } }));
}

export function postsOrdenados(sp: SitePublicado): Conteudo[] {
  return sp.conteudos
    .filter((c) => c.tipo === 'post')
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.publicado_em ?? '').localeCompare(a.c.publicado_em ?? '') || a.i - b.i)
    .map((x) => x.c);
}

export interface PaginaDoBlog {
  numero: number;
  total: number;
  posts: Conteudo[];
}

/** Páginas do blog (12 por página, mais novos primeiro). Sempre há ao menos a página 1. */
export function paginasDoBlog(sp: SitePublicado): PaginaDoBlog[] {
  const posts = postsOrdenados(sp);
  const total = Math.max(1, Math.ceil(posts.length / POSTS_POR_PAGINA));
  return Array.from({ length: total }, (_, i) => ({
    numero: i + 1,
    total,
    posts: posts.slice(i * POSTS_POR_PAGINA, (i + 1) * POSTS_POR_PAGINA),
  }));
}

/** Endereço da capa: a própria `capa_url` ou a gerada em `/capas/{slug}.png`. */
export function urlDaCapa(c: Conteudo): string {
  return c.capa_url || `/capas/${c.slug}.png`;
}

function normalizar(t: string | null | undefined): string {
  return (t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function palavras(t: string | null | undefined): string[] {
  return normalizar(t)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 3);
}

function pontuacao(base: Conteudo, outro: Conteudo): number {
  let p = 0;
  const bs = normalizar(base.servico);
  if (bs && bs === normalizar(outro.servico)) p += 3;
  const bk = normalizar(base.palavra_chave);
  const ok = normalizar(outro.palavra_chave);
  if (bk && ok && bk === ok) p += 4;
  const alvo = new Set([...palavras(base.palavra_chave), ...palavras(base.servico)]);
  if (alvo.size) {
    const texto = new Set([...palavras(outro.palavra_chave), ...palavras(outro.servico), ...palavras(outro.titulo)]);
    for (const w of alvo) if (texto.has(w)) p += 1;
  }
  return p;
}

/** post → o conteúdo a que aponta; serviço → posts que apontam para ele; depois por palavra-chave/serviço. */
export function relacionados(sp: SitePublicado, conteudo: Conteudo, n = 3): Conteudo[] {
  const outros = sp.conteudos.filter((c) => c.id !== conteudo.id && !(c.tipo === 'institucional' && conteudo.tipo !== 'institucional'));
  const escolhidos: Conteudo[] = [];
  const usar = (c: Conteudo | undefined) => {
    if (c && !escolhidos.includes(c) && c.id !== conteudo.id) escolhidos.push(c);
  };

  if (conteudo.relacionado_id != null) usar(outros.find((c) => c.id === conteudo.relacionado_id));
  outros.filter((c) => c.relacionado_id === conteudo.id).forEach(usar);

  const restante = outros
    .filter((c) => !escolhidos.includes(c))
    .map((c, i) => ({ c, p: pontuacao(conteudo, c), i }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i);
  restante.forEach((x) => usar(x.c));

  // Sem afinidade suficiente: completa com o mesmo tipo e depois com o restante, na ordem do site.
  if (escolhidos.length < n) {
    outros.filter((c) => c.tipo === conteudo.tipo).forEach(usar);
    outros.forEach(usar);
  }
  return escolhidos.slice(0, Math.max(0, n));
}

/** Páginas do blog para a rota `blog/pagina/[n]` (a página 1 é `/blog`). */
export function caminhosPaginasBlog(sp: SitePublicado): { params: { n: string }; props: { pagina: number } }[] {
  return paginasDoBlog(sp)
    .filter((p) => p.numero > 1)
    .map((p) => ({ params: { n: String(p.numero) }, props: { pagina: p.numero } }));
}
