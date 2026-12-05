import { access, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { carregarDaPasta } from './pasta.ts';
import type { SitePublicado } from './tipos.ts';

export interface OpcoesCarregarSite {
  supabaseUrl: string;
  chavePublica: string;
  token: string;
  fetch?: typeof fetch;
}

const PREFIXO = 'Não foi possível ler o conteúdo do site';
const TEMPO_LIMITE_MS = 10_000;

export function falha(motivo: string): Error {
  return new Error(`${PREFIXO}: ${motivo}`);
}

export function validar(dados: unknown): SitePublicado {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw falha('resposta inesperada');
  const d = dados as Partial<SitePublicado>;
  if (!d.site || typeof d.site !== 'object') throw falha('resposta sem o campo "site"');
  const removidos = Array.isArray(d.removidos) ? d.removidos : [];
  const fora = new Set(removidos);
  return {
    ...(d as SitePublicado),
    // Defesa: o que está em `removidos` (ou, se vier `status`, não está publicado) nunca é gerado, mesmo que o banco devolva o conteúdo.
    conteudos: (Array.isArray(d.conteudos) ? d.conteudos : []).filter(
      (c) => !fora.has(c.slug) && ((c as { status?: string }).status ?? 'publicado') === 'publicado',
    ),
    removidos,
    redirecionamentos: Array.isArray(d.redirecionamentos) ? d.redirecionamentos : [],
  };
}

/** Lê o conteúdo publicado do site (RPC `site_publicado`). Lança em qualquer falha: a construção deve parar. */
export async function carregarSite(o: OpcoesCarregarSite): Promise<SitePublicado> {
  const f = o.fetch ?? fetch;
  const url = `${o.supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/site_publicado`;
  const headers: Record<string, string> = { apikey: o.chavePublica, 'Content-Type': 'application/json' };
  // Chaves novas (sb_publishable_...) não são JWT; só as antigas (eyJ...) vão também em Authorization.
  if (o.chavePublica.startsWith('eyJ')) headers.Authorization = `Bearer ${o.chavePublica}`;

  let r: Response;
  try {
    r = await f(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_token: o.token }),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (e) {
    throw falha(e instanceof Error ? e.message : String(e));
  }
  const texto = await r.text().catch(() => '');
  if (!r.ok) throw falha(`HTTP ${r.status} ${texto.slice(0, 200)}`.trim());
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw falha('resposta não é JSON válido');
  }
  return validar(dados);
}

/**
 * Ordem: SITE_CONTEUDO_ARQUIVO (JSON) → pasta de conteúdo do repositório (SITE_CONTEUDO_PASTA, padrão "conteudo",
 * se tiver site.yml) → SUPABASE_URL + SUPABASE_KEY + SITE_BUILD_TOKEN.
 */
export async function carregarSiteDoAmbiente(
  env: Record<string, string | undefined> = process.env,
  opcoes: { fetch?: typeof fetch; raiz?: string } = {},
): Promise<SitePublicado> {
  const arquivo = env.SITE_CONTEUDO_ARQUIVO;
  if (arquivo) {
    let texto: string;
    try {
      texto = await readFile(arquivo, 'utf8');
    } catch (e) {
      throw falha(`arquivo ${arquivo}: ${e instanceof Error ? e.message : String(e)}`);
    }
    let dados: unknown;
    try {
      dados = JSON.parse(texto);
    } catch {
      throw falha(`arquivo ${arquivo} não é JSON válido`);
    }
    return validar(dados);
  }
  const nomePasta = env.SITE_CONTEUDO_PASTA || 'conteudo';
  const pasta = isAbsolute(nomePasta) ? nomePasta : join(opcoes.raiz ?? process.cwd(), nomePasta);
  if (await access(join(pasta, 'site.yml')).then(() => true, () => false)) return carregarDaPasta(pasta);
  const faltam = ['SUPABASE_URL', 'SUPABASE_KEY', 'SITE_BUILD_TOKEN'].filter((n) => !env[n]);
  if (faltam.length) {
    throw falha(`faltam variáveis de ambiente: ${faltam.join(', ')} (ou defina SITE_CONTEUDO_ARQUIVO, ou crie conteudo/site.yml)`);
  }
  return carregarSite({
    supabaseUrl: env.SUPABASE_URL!,
    chavePublica: env.SUPABASE_KEY!,
    token: env.SITE_BUILD_TOKEN!,
    fetch: opcoes.fetch,
  });
}
