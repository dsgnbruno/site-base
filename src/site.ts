import { carregarSiteDoAmbiente } from './carregar.ts';
import type { SitePublicado } from './tipos.ts';

/** Onde `integracaoSiteBase` guarda o conteúdo já lido no astro.config (mesmo processo da construção). */
export const CHAVE_CONTEUDO = Symbol.for('@brunofaria/site-base/conteudo');

let memo: Promise<SitePublicado> | null = null;

/**
 * O conteúdo do site, lido uma única vez por construção (as páginas e endpoints compartilham).
 * Se a integração já recebeu o conteúdo no astro.config, reaproveita esse (sem segunda leitura do banco).
 */
export function siteAtual(): Promise<SitePublicado> {
  const daIntegracao = (globalThis as Record<symbol, unknown>)[CHAVE_CONTEUDO] as SitePublicado | undefined;
  if (daIntegracao) return Promise.resolve(daIntegracao);
  memo ??= carregarSiteDoAmbiente();
  return memo;
}
