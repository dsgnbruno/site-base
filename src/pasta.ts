// Leitura do conteúdo a partir da pasta conteudo/ do repositório do site (sites independentes, 2026-12-05).
// Devolve o mesmo SitePublicado que a RPC site_publicado, para o resto da base não mudar.
//
// conteudo/site.yml                         site + perfil_publico
// conteudo/perfil.yml                       perfil do cliente (só para as skills; não entra no site)
// conteudo/<tipo>/<slug com / trocada por __>.md   cabeçalho YAML entre --- e corpo em Markdown
// conteudo/redirecionamentos.yml            lista de { de, para }
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { parse } from 'yaml';
import { falha, validar } from './carregar.ts';
import type { Conteudo, Faq, SitePublicado, TipoConteudo } from './tipos.ts';

const TIPOS: TipoConteudo[] = ['institucional', 'servico_local', 'post'];

export interface CabecalhoConteudo {
  titulo: string;
  descricao?: string | null;
  slug?: string;
  capa_url?: string | null;
  faq?: Faq[] | null;
  palavra_chave?: string | null;
  servico?: string | null;
  cidade?: string | null;
  personalizada?: boolean;
  no_menu?: boolean;
  ordem?: number;
  relacionado?: string | null;
  publicado_em?: string | null;
  atualizado_em?: string | null;
  idioma?: string;
  ativo?: boolean;
  rascunho?: boolean;
}

const nomeCurto = (caminho: string) => caminho.split(/[\\/]/).slice(-2).join('/');

/** Separa o cabeçalho YAML (entre ---) do corpo. Lança com o nome do arquivo se o YAML for inválido ou faltar título. */
export function lerArquivoConteudo(texto: string, arquivo: string): { cabecalho: CabecalhoConteudo; corpo: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(texto.replace(/^\uFEFF/, ''));
  if (!m) throw falha(`${arquivo}: falta o cabeçalho entre linhas ---`);
  let cab: unknown;
  try {
    cab = parse(m[1]);
  } catch (e) {
    throw falha(`${arquivo}: cabeçalho YAML inválido (${e instanceof Error ? e.message.split('\n')[0] : String(e)})`);
  }
  if (!cab || typeof cab !== 'object' || Array.isArray(cab)) throw falha(`${arquivo}: cabeçalho vazio ou inválido`);
  const c = cab as CabecalhoConteudo;
  if (typeof c.titulo !== 'string' || !c.titulo.trim()) throw falha(`${arquivo}: falta o campo titulo`);
  return { cabecalho: c, corpo: m[2] };
}

async function lerYaml(caminho: string, obrigatorio: boolean): Promise<unknown> {
  let texto: string;
  try {
    texto = await readFile(caminho, 'utf8');
  } catch (e) {
    if (!obrigatorio && (e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw falha(`${nomeCurto(caminho)}: ${e instanceof Error ? e.message : String(e)}`);
  }
  try {
    return parse(texto);
  } catch (e) {
    throw falha(`${nomeCurto(caminho)}: YAML inválido (${e instanceof Error ? e.message.split('\n')[0] : String(e)})`);
  }
}

async function arquivosMd(pasta: string): Promise<string[]> {
  try {
    return (await readdir(pasta)).filter((n) => n.endsWith('.md')).sort();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}

/** Lê o site inteiro da pasta (normalmente <repositório>/conteudo). Qualquer problema lança: a construção deve parar. */
export async function carregarDaPasta(pasta: string): Promise<SitePublicado> {
  const base = (await lerYaml(join(pasta, 'site.yml'), true)) as Partial<SitePublicado> | null;
  if (!base || typeof base !== 'object' || !base.site) throw falha('site.yml sem o campo "site"');

  const lidos: { tipo: TipoConteudo; slug: string; arquivo: string; cab: CabecalhoConteudo; corpo: string }[] = [];
  for (const tipo of TIPOS) {
    for (const nome of await arquivosMd(join(pasta, tipo))) {
      const caminho = join(pasta, tipo, nome);
      const arquivo = relative(join(pasta, '..'), caminho).split('\\').join('/');
      const { cabecalho, corpo } = lerArquivoConteudo(await readFile(caminho, 'utf8'), arquivo);
      const slug = typeof cabecalho.slug === 'string' ? cabecalho.slug : nome.replace(/\.md$/, '').split('__').join('/');
      lidos.push({ tipo, slug, arquivo, cab: cabecalho, corpo });
    }
  }
  lidos.sort((a, b) => a.arquivo.localeCompare(b.arquivo));
  const ids = new Map(lidos.map((l, i) => [l.slug, i + 1]));

  const conteudos: Conteudo[] = [];
  const removidos: string[] = [];
  lidos.forEach((l, i) => {
    if (l.cab.rascunho === true) return;
    if (l.cab.ativo === false) {
      removidos.push(l.slug);
      return;
    }
    const c = l.cab;
    conteudos.push({
      id: i + 1,
      tipo: l.tipo,
      slug: l.slug,
      titulo: c.titulo.trim(),
      descricao: c.descricao ?? null,
      corpo: l.corpo.trim() ? l.corpo : null,
      capa_url: c.capa_url ?? null,
      faq: Array.isArray(c.faq) ? c.faq : null,
      palavra_chave: c.palavra_chave ?? null,
      servico: c.servico ?? null,
      cidade: c.cidade ?? null,
      personalizada: c.personalizada === true,
      no_menu: c.no_menu === true,
      ordem: typeof c.ordem === 'number' ? c.ordem : 0,
      relacionado_id: c.relacionado ? (ids.get(c.relacionado) ?? null) : null,
      publicado_em: c.publicado_em ? String(c.publicado_em) : null,
      atualizado_em: c.atualizado_em ? String(c.atualizado_em) : null,
      idioma: c.idioma ?? String((base.site as { idioma?: string }).idioma ?? 'pt-BR'),
    });
  });

  const redir = await lerYaml(join(pasta, 'redirecionamentos.yml'), false);
  return validar({
    site: base.site,
    perfil_publico: base.perfil_publico ?? { contatos: {}, chamadas: [], servicos: [], cidades: [] },
    conteudos,
    removidos,
    redirecionamentos: Array.isArray(redir) ? redir : [],
  });
}
