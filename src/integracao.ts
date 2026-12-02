import { access, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { urlPermitida } from './markdown.ts';
import { CHAVE_CONTEUDO } from './site.ts';
import type { SitePublicado } from './tipos.ts';

const escRegex = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const semBarras = (t: string) => t.replace(/^\/+|\/+$/g, '');

/**
 * Modo `vercel`: acrescenta ao `.vercel/output/config.json` os redirecionamentos 308 e as páginas removidas (410),
 * antes de `{"handle":"filesystem"}`. Modo `estatico`: não mexe em nada (páginas removidas simplesmente não são geradas ⇒ 404).
 */
export function aplicarRotasVercel<T extends { routes?: any[] }>(config: T, sp: SitePublicado): T {
  if (sp.site.modo_saida !== 'vercel') return config;
  const rotas = [...(config.routes ?? [])];
  const i = rotas.findIndex((r) => r && r.handle === 'filesystem');
  if (i < 0) throw new Error('config.json da Vercel sem {"handle":"filesystem"}: confira o adaptador @astrojs/vercel.');
  const novas: any[] = [];
  for (const r of sp.redirecionamentos) {
    const de = semBarras(r.de);
    const para = /^https?:\/\//i.test(r.para) ? r.para : `/${semBarras(r.para)}`;
    if (!de || !urlPermitida(para)) continue;
    novas.push({ src: `^/${escRegex(de)}/?$`, status: 308, headers: { Location: para } });
  }
  for (const slug of sp.removidos) {
    const s = semBarras(slug);
    if (s) novas.push({ src: `^/${escRegex(s)}/?$`, status: 410, dest: '/410.html' });
  }
  rotas.splice(i, 0, ...novas);
  return { ...config, routes: rotas };
}

async function arquivoPlano410(base: string): Promise<void> {
  const pasta = join(base, '410');
  try {
    await access(join(pasta, 'index.html'));
  } catch {
    return;
  }
  await rename(join(pasta, 'index.html'), join(base, '410.html'));
  await rm(pasta, { recursive: true, force: true });
}

/**
 * Integração da base: compila os `.ts`/`.astro` do pacote, inlina o CSS (sem requisição extra), gera `/410.html`
 * (modo `vercel`) e aplica as rotas 308/410 ao final da construção.
 */
export function integracaoSiteBase(opcoes: { conteudo: SitePublicado }): AstroIntegration {
  const sp = opcoes.conteudo;
  // As páginas (siteAtual) reaproveitam este conteúdo em vez de ler o banco de novo.
  (globalThis as Record<symbol, unknown>)[CHAVE_CONTEUDO] = sp;
  let raiz = process.cwd();
  return {
    name: '@brunofaria/site-base',
    hooks: {
      'astro:config:done': ({ config }) => {
        raiz = fileURLToPath(config.root);
      },
      'astro:config:setup': ({ updateConfig, injectRoute }) => {
        updateConfig({
          vite: { ssr: { noExternal: ['@brunofaria/site-base'] } },
          build: { inlineStylesheets: 'always' },
        });
        if (sp.site.modo_saida === 'vercel') {
          injectRoute({ pattern: '/410', entrypoint: '@brunofaria/site-base/paginas/Pagina410.astro' });
        }
      },
      'astro:build:done': async ({ logger, dir }) => {
        if (sp.site.modo_saida !== 'vercel') return;
        // A Vercel serve `dest: "/410.html"` a partir de um arquivo: `410/index.html` vira `410.html`.
        for (const base of [fileURLToPath(dir), join(raiz, '.vercel/output/static')]) await arquivoPlano410(base);
        const arquivo = join(raiz, '.vercel/output/config.json');
        let texto: string;
        try {
          texto = await readFile(arquivo, 'utf8');
        } catch {
          throw new Error('modo_saida "vercel" exige o adaptador @astrojs/vercel (não achei .vercel/output/config.json).');
        }
        await writeFile(arquivo, JSON.stringify(aplicarRotasVercel(JSON.parse(texto), sp), null, 2));
        logger.info(`${sp.removidos.length} página(s) removida(s) (410), ${sp.redirecionamentos.length} redirecionamento(s) (308).`);
      },
    },
  };
}
