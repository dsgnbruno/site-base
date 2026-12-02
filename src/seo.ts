import type { Conteudo, Faq, ItemBreadcrumb, Site } from './tipos.ts';

export interface EntradaMeta {
  title: string;
  meta: { name?: string; property?: string; content: string }[];
  canonical: string;
}

export interface OpcoesMeta {
  titulo: string;
  descricao: string;
  url: string;
  imagem?: string;
  tipo: 'website' | 'article';
  publicadoEm?: string;
  site: Site;
}

const MAX_TITULO = 60;
const MAX_DESCRICAO = 155;

/** Corta em `max` caracteres, sempre no fim de uma palavra (sem reticências). */
function cortar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max + 1);
  const espaco = corte.lastIndexOf(' ');
  const base = espaco > 0 ? corte.slice(0, espaco) : t.slice(0, max);
  return base.replace(/[\s,;:.\-–—|]+$/, '');
}

/** JSON-LD seguro para `<script type="application/ld+json">`: `<` e separadores de linha escapados. */
export function serializarJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function origemDoSite(site: Site): string {
  const d = (site.dominio ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return d ? `https://${d}` : '';
}

/** URL absoluta (ou caminho, se o site não tem domínio), sem barra final. */
export function urlAbsoluta(site: Site, urlOuCaminho: string): string {
  const origem = origemDoSite(site);
  let u = urlOuCaminho.trim();
  if (/^https?:\/\//i.test(u)) return u.replace(/\/+$/, '');
  if (!u.startsWith('/')) u = `/${u}`;
  u = u.replace(/\/+$/, '');
  return `${origem}${u}`;
}

export function metaTags(c: OpcoesMeta): EntradaMeta {
  if (!origemDoSite(c.site)) {
    throw new Error('Site sem domínio: defina o domínio do site no painel antes de construir (canonical e og:url precisam de URL absoluta).');
  }
  const sufixo = ` | ${c.site.nome}`;
  const titulo = c.titulo.replace(/\s+/g, ' ').trim();
  const title = titulo.length + sufixo.length <= MAX_TITULO ? `${titulo}${sufixo}` : cortar(titulo, MAX_TITULO);
  const descricao = cortar(c.descricao ?? '', MAX_DESCRICAO);
  const canonical = urlAbsoluta(c.site, c.url);
  const locale = (c.site.idioma || 'pt-BR').replace('-', '_');

  const meta: EntradaMeta['meta'] = [
    ...(descricao ? [{ name: 'description', content: descricao }] : []),
    { property: 'og:title', content: title },
    ...(descricao ? [{ property: 'og:description', content: descricao }] : []),
    { property: 'og:type', content: c.tipo },
    { property: 'og:url', content: canonical },
    { property: 'og:site_name', content: c.site.nome },
    { property: 'og:locale', content: locale },
    { name: 'twitter:card', content: c.imagem ? 'summary_large_image' : 'summary' },
    { name: 'twitter:title', content: title },
    ...(descricao ? [{ name: 'twitter:description', content: descricao }] : []),
  ];
  if (c.imagem) {
    const img = urlAbsoluta(c.site, c.imagem);
    meta.push({ property: 'og:image', content: img }, { name: 'twitter:image', content: img });
  }
  if (c.tipo === 'article' && c.publicadoEm) {
    meta.push({ property: 'article:published_time', content: c.publicadoEm });
  }
  return { title, meta, canonical };
}

type JsonLd = Record<string, unknown>;

export function jsonLdNegocio(site: Site): JsonLd {
  const d = site.dados_negocio ?? {};
  const e = d.endereco;
  const o: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: site.nome,
    url: origemDoSite(site) || undefined,
    telephone: d.telefone,
    email: d.email,
    description: d.descricao,
    image: d.imagem ? urlAbsoluta(site, d.imagem) : undefined,
    sameAs: d.redes?.length ? d.redes : undefined,
    address: e
      ? {
          '@type': 'PostalAddress',
          streetAddress: e.rua,
          addressLocality: e.cidade,
          addressRegion: e.uf,
          postalCode: e.cep,
          addressCountry: 'BR',
        }
      : undefined,
  };
  return limpar(o);
}

export function jsonLdArtigo(c: Conteudo, site: Site): JsonLd {
  const url = urlAbsoluta(site, c.slug);
  return limpar({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: cortar(c.titulo, 110),
    description: c.descricao ?? undefined,
    image: c.capa_url ? urlAbsoluta(site, c.capa_url) : undefined,
    datePublished: c.publicado_em ?? undefined,
    dateModified: c.atualizado_em ?? c.publicado_em ?? undefined,
    inLanguage: c.idioma || site.idioma,
    mainEntityOfPage: url,
    author: { '@type': 'Organization', name: site.nome },
    publisher: { '@type': 'Organization', name: site.nome },
  });
}

export function jsonLdFaq(faq: Faq[] | null | undefined): JsonLd | null {
  const itens = (faq ?? []).filter((f) => f && f.pergunta && f.resposta);
  if (!itens.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: itens.map((f) => ({
      '@type': 'Question',
      name: f.pergunta,
      acceptedAnswer: { '@type': 'Answer', text: f.resposta },
    })),
  };
}

export function jsonLdBreadcrumb(itens: ItemBreadcrumb[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: itens.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.nome, item: it.url })),
  };
}

function limpar(o: JsonLd): JsonLd {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v === undefined || v === null || v === '') delete o[k];
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const f = limpar(v as JsonLd);
      if (Object.keys(f).filter((x) => x !== '@type').length === 0) delete o[k];
    }
  }
  return o;
}
