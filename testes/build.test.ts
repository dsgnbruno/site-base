// Constrói o `exemplo/` como um site de cliente de verdade: o pacote é empacotado (`npm pack`) e instalado
// do tarball em node_modules (não por symlink), para provar que o Astro compila os .ts/.astro do pacote.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync as writeFileSync_ } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const raiz = resolve(import.meta.dirname, '..');
let tmp = '';
let site = '';

function construir(arquivo: string, extra: Record<string, string | undefined> = {}) {
  rmSync(join(site, 'dist'), { recursive: true, force: true });
  rmSync(join(site, '.vercel'), { recursive: true, force: true });
  const env: Record<string, string | undefined> = { ...process.env, ...extra };
  delete env.SITE_CONTEUDO_ARQUIVO;
  if (arquivo) env.SITE_CONTEUDO_ARQUIVO = join(site, arquivo);
  return spawnSync('npx', ['astro', 'build'], { cwd: site, env: env as NodeJS.ProcessEnv, encoding: 'utf8', timeout: 180_000 });
}
const html = (caminho: string, saida: string) => readFileSync(join(saida, caminho), 'utf8');
const jsonLds = (h: string) =>
  [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
const tipos = (h: string) => jsonLds(h).map((j) => j['@type']);
const contar = (h: string, re: RegExp) => (h.match(re) ?? []).length;

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), 'site-base-build-'));
  const nome = execFileSync('npm', ['pack', '--silent', '--pack-destination', tmp], { cwd: raiz, encoding: 'utf8' }).trim().split('\n').pop()!;
  site = join(tmp, 'site');
  cpSync(join(raiz, 'exemplo'), site, {
    recursive: true,
    filter: (s) => !/\/(node_modules|dist|\.vercel|\.astro)(\/|$)/.test(s),
  });
  const pj = join(site, 'package.json');
  writeFileSync_(pj, readFileSync(pj, 'utf8').replace('file:..', `file:${join(tmp, nome)}`));
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: site, stdio: 'pipe', timeout: 240_000 });
}, 300_000);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));



describe('astro build do exemplo (modo vercel, pacote instalado do tarball)', () => {
  let saida = '';
  let leituras = -1;
  beforeAll(() => {
    // Conta as leituras do arquivo de conteúdo no processo do build (substitui fs/promises.readFile antes de tudo).
    const contador = join(tmp, 'contador.mjs');
    writeFileSync_(
      contador,
      `import fs from 'node:fs/promises';\nimport { syncBuiltinESMExports } from 'node:module';\n` +
        `let n = 0; const orig = fs.readFile;\n` +
        `fs.readFile = function (f, ...r) { if (String(f) === process.env.SITE_CONTEUDO_ARQUIVO) n++; return orig.call(this, f, ...r); };\n` +
        `syncBuiltinESMExports();\nprocess.on('exit', () => process.stderr.write('LEITURAS_CONTEUDO=' + n + '\\n'));\n`,
    );
    const r = construir('conteudo.json', { NODE_OPTIONS: `--import ${pathToFileURL(contador).href}` });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    leituras = Number(/LEITURAS_CONTEUDO=(\d+)/.exec(r.stderr)?.[1] ?? -1);
    saida = join(site, '.vercel/output/static');
  }, 200_000);

  it('o conteúdo é lido uma única vez por construção (config + páginas)', () => {
    expect(leituras).toBe(1);
  });

  const paginas = ['index.html', 'sobre/index.html', 'implante-dentario-sao-paulo/index.html', 'blog/index.html', 'blog/dica-01/index.html', 'blog/dica-14/index.html'];

  it.each(paginas)('%s: 1 h1, title, description, canonical, og:title e JSON-LD válido', (p) => {
    const h = html(p, saida);
    expect(contar(h, /<h1[ >]/g)).toBe(1);
    expect(h).toMatch(/<title>[^<]+<\/title>/);
    expect(h).toMatch(/<meta name="description" content="[^"]+"/);
    expect(h).toMatch(/<link rel="canonical" href="https:\/\/clinicaexemplo\.com\.br[^"]*"/);
    expect(h).toMatch(/<meta property="og:title" content="[^"]+"/);
    expect(jsonLds(h).length).toBeGreaterThan(0);
    expect(h).toContain('<html lang="pt-BR">');
  });

  it('post tem Article + BreadcrumbList; serviço com FAQ tem FAQPage', () => {
    const post = tipos(html('blog/dica-02/index.html', saida));
    expect(post).toContain('Article');
    expect(post).toContain('BreadcrumbList');
    const servico = tipos(html('implante-dentario-sao-paulo/index.html', saida));
    expect(servico).toContain('FAQPage');
    expect(servico).toContain('BreadcrumbList');
    expect(tipos(html('sobre/index.html', saida))).not.toContain('FAQPage');
  });

  it('corpo em Markdown: h1 do corpo vira h2, <script> literal não é executável, link externo com rel', () => {
    const h = html('blog/dica-02/index.html', saida);
    expect(h).toContain('<h2>Título dentro do corpo</h2>');
    expect(h).not.toContain('<script>alert');
    expect(h).toContain('rel="noopener"');
  });

  it('/blog lista só publicados, do mais novo para o mais antigo, 12 por página', () => {
    const h = html('blog/index.html', saida);
    const links = [...h.matchAll(/<h2><a href="\/(blog\/dica-\d+)">/g)].map((m) => m[1]);
    expect(links.length).toBe(12);
    const conteudo = JSON.parse(readFileSync(join(site, 'conteudo.json'), 'utf8'));
    const esperado = conteudo.conteudos
      .filter((c: any) => c.tipo === 'post')
      .sort((a: any, b: any) => b.publicado_em.localeCompare(a.publicado_em))
      .map((c: any) => c.slug);
    expect(links).toEqual(esperado.slice(0, 12));
    const p2 = html('blog/pagina/2/index.html', saida);
    expect([...p2.matchAll(/<h2><a href="\/(blog\/dica-\d+)">/g)].map((m) => m[1])).toEqual(esperado.slice(12));
    expect(h).toContain('rel="next"');
    expect(h).not.toContain('Serviço antigo');
  });

  it('nenhuma rota é gerada duas vezes: cada post só em blog/, cada página só na raiz', () => {
    expect(existsSync(join(saida, 'dica-01'))).toBe(false);
    expect(existsSync(join(saida, 'blog/blog'))).toBe(false);
    expect(existsSync(join(saida, 'blog/dica-01/index.html'))).toBe(true);
  });

  it('(RF 5) desativado: sem HTML, fora do menu, do sitemap e do llms.txt; rota 410 no config.json', () => {
    expect(existsSync(join(saida, 'servico-antigo'))).toBe(false);
    const sitemap = html('sitemap.xml', saida);
    const llms = html('llms.txt', saida);
    expect(sitemap).not.toContain('servico-antigo');
    expect(llms).not.toContain('servico-antigo');
    expect(llms).not.toContain('Serviço antigo');
    for (const p of ['index.html', 'sobre/index.html', 'blog/index.html']) {
      const h = html(p, saida);
      expect(h).not.toContain('servico-antigo');
      expect(h).not.toContain('Serviço antigo');
    }
    const cfg = JSON.parse(readFileSync(join(site, '.vercel/output/config.json'), 'utf8'));
    const i410 = cfg.routes.findIndex((r: any) => r.status === 410 && r.src === '^/servico-antigo/?$' && r.dest === '/410.html');
    const i308 = cfg.routes.findIndex((r: any) => r.status === 308 && r.src === '^/quem-somos/?$' && r.headers.Location === '/sobre');
    const fs = cfg.routes.findIndex((r: any) => r.handle === 'filesystem');
    expect(i410).toBeGreaterThanOrEqual(0);
    expect(i308).toBeGreaterThanOrEqual(0);
    expect(i410).toBeLessThan(fs);
    expect(i308).toBeLessThan(fs);
    expect(statSync(join(saida, '410.html')).isFile()).toBe(true);
    const g = html('410.html', saida);
    expect(g).toContain('Esta página foi removida');
    expect(g).toContain('<meta name="robots" content="noindex"');
  });

  it('rascunho não aparece em nada', () => {
    expect(existsSync(join(saida, 'rascunho-secreto'))).toBe(false);
    const tudo = ['index.html', 'sitemap.xml', 'llms.txt', 'sobre/index.html'].map((p) => html(p, saida)).join('\n');
    expect(tudo).not.toMatch(/rascunho/i);
    expect(tudo).not.toContain('NAO-DEVE-APARECER');
  });

  it('menu: institucionais no_menu + links do tema + Blog', () => {
    const h = html('index.html', saida);
    expect(h).toContain('<a href="/sobre">Sobre a clínica</a>');
    expect(h).toContain('<a href="/contato-externo">Agende</a>');
    expect(h).toContain('<a href="/blog">Blog</a>');
  });

  it('sitemap, llms.txt e robots.txt', () => {
    expect(html('sitemap.xml', saida)).toContain('<loc>https://clinicaexemplo.com.br/blog/dica-03</loc>');
    expect(html('llms.txt', saida)).toContain('# Clínica Exemplo');
    expect(html('robots.txt', saida)).toContain('Sitemap: https://clinicaexemplo.com.br/sitemap.xml');
  });

  it('capa PNG 1200×630 quando não há capa_url; og:image aponta para ela', async () => {
    const sharp = (await import('sharp')).default;
    const m = await sharp(join(saida, 'capas/blog/dica-02.png')).metadata();
    expect([m.width, m.height]).toEqual([1200, 630]);
    expect(html('blog/dica-02/index.html', saida)).toContain('content="https://clinicaexemplo.com.br/capas/blog/dica-02.png"');
    expect(existsSync(join(saida, 'capas/blog/dica-01.png'))).toBe(false); // dica-01 tem capa própria
    expect(html('blog/dica-01/index.html', saida)).toContain('content="https://clinicaexemplo.com.br/capa-propria.png"');
  });

  it('rastreador inline com o slug do site e sem segredos no HTML', () => {
    const arquivos = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(join(d, e.name)) : [join(d, e.name)]));
    const textos = arquivos(saida).filter((f) => /\.(html|xml|txt)$/.test(f));
    const h = html('index.html', saida);
    expect(h).toContain('https://brunofaria.com/api/t');
    expect(h).toContain('site:"clinica-exemplo"');
    for (const f of textos) {
      const t = readFileSync(f, 'utf8');
      expect(t).not.toMatch(/SUPABASE|SITE_BUILD_TOKEN|sb_publishable|service_role/i);
    }
    expect(textos.some((f) => f.endsWith('index.html'))).toBe(true);
  });
});

describe('astro build do exemplo (modo estatico)', () => {
  it('nada é patchado e o removido não é gerado (⇒ 404)', () => {
    const r = construir('conteudo-estatico.json');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(existsSync(join(site, '.vercel'))).toBe(false);
    expect(existsSync(join(site, 'dist/index.html'))).toBe(true);
    expect(existsSync(join(site, 'dist/servico-antigo'))).toBe(false);
    expect(existsSync(join(site, 'dist/410.html'))).toBe(false);
    expect(readFileSync(join(site, 'dist/sitemap.xml'), 'utf8')).not.toContain('servico-antigo');
  }, 200_000);
});

describe('(RF 1) falha na leitura do conteúdo derruba a construção', () => {
  it('sem SITE_CONTEUDO_ARQUIVO e sem variáveis do banco ⇒ código ≠ 0', () => {
    const r = construir('', { SUPABASE_URL: undefined, SUPABASE_KEY: undefined, SITE_BUILD_TOKEN: undefined });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toContain('Não foi possível ler o conteúdo do site');
  }, 120_000);
  it('servidor fora do ar ⇒ código ≠ 0 e nada em dist/', () => {
    const r = construir('', { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_KEY: 'k', SITE_BUILD_TOKEN: 't' });
    expect(r.status).not.toBe(0);
    expect(existsSync(join(site, 'dist/index.html'))).toBe(false);
    expect(existsSync(join(site, '.vercel/output/static/index.html'))).toBe(false);
  }, 120_000);
});
