import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { carregarSiteDoAmbiente } from '../src/carregar.ts';
import { pngCapa, svgCapa } from '../src/capa.ts';
import { aplicarRotasVercel } from '../src/integracao.ts';
import { gerarLlms } from '../src/llms.ts';
import { renderizarMarkdown } from '../src/markdown.ts';
import { scriptRastreador } from '../src/rastreador.ts';
import { gerarRobots } from '../src/robots.ts';
import { caminhosCapas, caminhosConteudo, caminhosEstaticos, caminhosPosts, paginasDoBlog } from '../src/rotas.ts';
import { jsonLdFaq, metaTags, serializarJsonLd } from '../src/seo.ts';
import { gerarSitemap } from '../src/sitemap.ts';
import { corSegura } from '../src/tema.ts';
import { conteudo, site, sitePublicado } from './fixtures.ts';

const sp = sitePublicado([
  conteudo({ id: 1, tipo: 'institucional', slug: 'sobre', titulo: 'Sobre', descricao: 'Quem somos', no_menu: true }),
  conteudo({ id: 2, tipo: 'servico_local', slug: 'implante-sp', titulo: 'Implante em SP' }),
  conteudo({ id: 3, slug: 'blog/a', titulo: 'Post A', publicado_em: '2026-10-01T00:00:00Z' }),
  conteudo({ id: 4, slug: 'blog/b', titulo: 'Post B', publicado_em: '2026-11-01T00:00:00Z' }),
  conteudo({ id: 5, tipo: 'institucional', slug: 'custom', personalizada: true }),
]);
sp.removidos = ['antiga'];
sp.redirecionamentos = [{ de: 'velha', para: '/sobre' }];

describe('serializarJsonLd', () => {
  it('escapa < e separadores de linha', () => {
    const s = serializarJsonLd({ a: '</script><script>alert(1)</script> ' });
    expect(s).not.toContain('<');
    expect(s).not.toContain(' ');
    expect(JSON.parse(s).a).toBe('</script><script>alert(1)</script> ');
  });
});

describe('metaTags (revisão da Tarefa 2)', () => {
  it('sem descrição não gera meta description', () => {
    const m = metaTags({ titulo: 't', descricao: '  ', url: '/x', tipo: 'website', site });
    expect(m.meta.find((x) => x.name === 'description')).toBeUndefined();
    expect(m.meta.find((x) => x.property === 'og:description')).toBeUndefined();
  });
  it('sem domínio falha com mensagem clara', () => {
    expect(() => metaTags({ titulo: 't', descricao: 'd', url: '/x', tipo: 'website', site: { ...site, dominio: null } })).toThrow(/domínio/);
  });
});

describe('rotas por tipo', () => {
  it('caminhosEstaticos aceita filtro de tipos', () => {
    expect(caminhosEstaticos(sp, ['post']).map((x) => x.params.slug)).toEqual(['blog/a', 'blog/b']);
  });
  it('conteúdo não inclui posts nem personalizadas', () => {
    expect(caminhosConteudo(sp).map((x) => x.params.slug)).toEqual(['sobre', 'implante-sp']);
  });
  it('posts: slug sem o prefixo blog/', () => {
    expect(caminhosPosts(sp).map((x) => x.params.slug)).toEqual(['a', 'b']);
  });
  it('post fora de blog/ falha o build', () => {
    expect(() => caminhosPosts(sitePublicado([conteudo({ id: 9, slug: 'solto' })]))).toThrow(/blog\//);
  });
  it('nenhum caminho é gerado duas vezes', () => {
    const todos = [...caminhosConteudo(sp).map((x) => x.params.slug), ...caminhosPosts(sp).map((x) => 'blog/' + x.params.slug)];
    expect(new Set(todos).size).toBe(todos.length);
  });
  it('capas só para quem não tem capa_url', () => {
    const s = sitePublicado([conteudo({ id: 1, slug: 'blog/a', capa_url: '/x.png' }), conteudo({ id: 2, slug: 'blog/b' })]);
    expect(caminhosCapas(s).map((x) => x.params.slug)).toEqual(['blog/b']);
  });
  it('blog paginado de 12, mais novo primeiro', () => {
    const posts = Array.from({ length: 25 }, (_, i) =>
      conteudo({ id: i + 1, slug: `blog/p${i + 1}`, publicado_em: `2026-11-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z` }),
    );
    const p = paginasDoBlog(sitePublicado(posts));
    expect(p.length).toBe(3);
    expect(p[0].posts.length).toBe(12);
    expect(p[2].posts.length).toBe(1);
    const datas = p.flatMap((x) => x.posts).map((x) => x.publicado_em!);
    expect([...datas].sort().reverse()).toEqual(datas);
    expect(paginasDoBlog(sitePublicado([])).length).toBe(1);
  });
});

describe('sitemap, llms, robots', () => {
  it('sitemap inclui início, páginas, blog e extras; nunca removidos', () => {
    const x = gerarSitemap(sp, ['/contato']);
    expect(x).toContain('<loc>https://clinicaexemplo.com.br/</loc>');
    expect(x).toContain('<loc>https://clinicaexemplo.com.br/sobre</loc>');
    expect(x).toContain('<loc>https://clinicaexemplo.com.br/blog</loc>');
    expect(x).toContain('<loc>https://clinicaexemplo.com.br/blog/a</loc>');
    expect(x).toContain('<loc>https://clinicaexemplo.com.br/contato</loc>');
    expect(x).toContain('<lastmod>2026-11-02</lastmod>');
    expect(x).not.toContain('antiga');
  });
  it('sitemap sem blog quando não há posts e escapa &', () => {
    const x = gerarSitemap(sitePublicado([]), ['/a&b']);
    expect(x).not.toContain('/blog');
    expect(x).toContain('/a&amp;b');
  });
  it('llms.txt lista páginas e posts, sem removidos', () => {
    const t = gerarLlms(sp);
    expect(t.startsWith('# Clínica Exemplo')).toBe(true);
    expect(t).toContain('[Sobre](https://clinicaexemplo.com.br/sobre): Quem somos');
    expect(t).toContain('[Post B](https://clinicaexemplo.com.br/blog/b)');
    expect(t).not.toContain('antiga');
  });
  it('robots', () => {
    expect(gerarRobots('clinicaexemplo.com.br')).toBe('User-agent: *\nAllow: /\n\nSitemap: https://clinicaexemplo.com.br/sitemap.xml\n');
    expect(() => gerarRobots('')).toThrow(/domínio/);
  });
});

describe('capa', () => {
  it('SVG usa as cores do tema, escapa e quebra em até 3 linhas', () => {
    const s = svgCapa('Título <b>enorme</b> com muitas palavras para quebrar em linhas diferentes e passar de três linhas sem dúvida alguma', {
      cor_primaria: '#112233', cor_fundo: '#445566', cor_texto: '#778899',
    });
    expect(s).toContain('#112233');
    expect(s).toContain('#445566');
    expect(s).toContain('#778899');
    expect(s).not.toContain('<b>');
    expect((s.match(/<tspan/g) ?? []).length).toBeLessThanOrEqual(3);
    expect(s).toContain('width="1200"');
  });
  it('cor perigosa cai no padrão', () => {
    expect(corSegura('red;}</style><script>', '#000000')).toBe('#000000');
    expect(corSegura('#abc', '#000000')).toBe('#abc');
    expect(svgCapa('t', { cor_primaria: '"><script>' })).not.toContain('<script>');
  });
  it('PNG 1200x630', async () => {
    const sharp = (await import('sharp')).default;
    const m = await sharp(await pngCapa('Olá mundo', {})).metadata();
    expect([m.width, m.height, m.format]).toEqual([1200, 630, 'png']);
  });
});

describe('rastreador', () => {
  it('script mínimo no protocolo de /api/t', () => {
    const js = scriptRastreador('clinica-exemplo');
    expect(js).toContain('https://brunofaria.com/api/t');
    expect(js).toContain('"clinica-exemplo"');
    expect(js).toContain('sendBeacon');
    expect(js).toContain('text/plain');
    expect(js).toContain('bf_s');
    expect(js).toContain('whatsapp_click');
    expect(() => new Function(js)).not.toThrow();
    expect(js.length).toBeLessThan(1800);
  });
  it('slug é embutido como literal seguro', () => {
    expect(() => new Function(scriptRastreador('a"; alert(1);//'))).not.toThrow();
    expect(scriptRastreador('a"b')).not.toContain('"a"b"');
  });
});

describe('integração Vercel', () => {
  const base = () => ({ version: 3, routes: [{ src: '^/_astro/(.*)$', headers: {}, continue: true }, { handle: 'filesystem' }] });
  it('insere 308 e 410 antes de handle filesystem', () => {
    const c = aplicarRotasVercel(base(), sp);
    const i = c.routes.findIndex((r: any) => r.handle === 'filesystem');
    const antes = c.routes.slice(0, i);
    expect(antes).toContainEqual({ src: '^/velha/?$', status: 308, headers: { Location: '/sobre' } });
    expect(antes).toContainEqual({ src: '^/antiga/?$', status: 410, dest: '/410.html' });
  });
  it('modo estático não altera nada', () => {
    const e = { ...sp, site: { ...sp.site, modo_saida: 'estatico' as const } };
    expect(aplicarRotasVercel(base(), e)).toEqual(base());
  });
  it('escapa regex no slug', () => {
    const x = { ...sp, removidos: ['a.b/c'] };
    const r = aplicarRotasVercel(base(), x).routes.find((r: any) => r.status === 410);
    expect(r!.src).toBe('^/a\\.b/c/?$');
  });
  it('sem handle filesystem, falha', () => {
    expect(() => aplicarRotasVercel({ version: 3, routes: [] }, sp)).toThrow(/filesystem/);
  });
});

describe('carregar ignora removidos que ainda vieram em conteudos', () => {
  it('filtra', async () => {
    const d = mkdtempSync(join(tmpdir(), 'sb-'));
    const f = join(d, 'c.json');
    writeFileSync(f, JSON.stringify({ ...sp, conteudos: [...sp.conteudos, { ...sp.conteudos[1], slug: 'rasc', status: 'rascunho' }], removidos: ['sobre'] }));
    const r = await carregarSiteDoAmbiente({ SITE_CONTEUDO_ARQUIVO: f });
    expect(r.conteudos.find((c) => c.slug === 'sobre')).toBeUndefined();
    expect(r.conteudos.find((c) => c.slug === 'rasc')).toBeUndefined();
  });
});

describe('markdown: um único h1', () => {
  it('# vira h2', () => {
    expect(renderizarMarkdown('# A\n\n## B')).toBe('<h2>A</h2>\n<h2>B</h2>\n');
  });
});

describe('json-ld seguro', () => {
  it('faq com < é serializado escapado', () => {
    expect(serializarJsonLd(jsonLdFaq([{ pergunta: 'a<b', resposta: 'c' }])!)).not.toContain('<');
  });
});

describe('revisão: slugs reservados', () => {
  it.each(['blog', 'blog/x', '410', 'capas', 'capas/x'])('página com slug %s falha o build', (slug) => {
    expect(() => caminhosConteudo(sitePublicado([conteudo({ id: 1, tipo: 'institucional', slug })]))).toThrow(/reservado/);
    expect(() => caminhosConteudo(sitePublicado([conteudo({ id: 1, tipo: 'servico_local', slug })]))).toThrow(/reservado/);
  });
  it('post blog/pagina/<n> falha o build (colide com a paginação)', () => {
    expect(() => caminhosPosts(sitePublicado([conteudo({ id: 1, slug: 'blog/pagina/2' })]))).toThrow(/pagina/);
    expect(caminhosPosts(sitePublicado([conteudo({ id: 1, slug: 'blog/paginas-uteis' })])).length).toBe(1);
  });
  it('slugs comuns continuam valendo', () => {
    expect(caminhosConteudo(sitePublicado([conteudo({ id: 1, tipo: 'institucional', slug: 'blogueiros' })])).length).toBe(1);
  });
});

describe('revisão: siteAtual reaproveita o conteúdo da integração', () => {
  it('não lê de novo quando a integração já carregou', async () => {
    const { integracaoSiteBase } = await import('../src/integracao.ts');
    const { siteAtual } = await import('../src/site.ts');
    integracaoSiteBase({ conteudo: sp });
    try {
      expect(await siteAtual()).toBe(sp);
    } finally {
      delete (globalThis as Record<symbol, unknown>)[Symbol.for('@brunofaria/site-base/conteudo')];
    }
  });
});
