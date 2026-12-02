import { carregarSiteDoAmbiente } from './carregar.ts';
import type { SitePublicado } from './tipos.ts';

let memo: Promise<SitePublicado> | null = null;

/** O conteúdo do site, lido uma única vez por construção (as páginas e endpoints compartilham). */
export function siteAtual(): Promise<SitePublicado> {
  memo ??= carregarSiteDoAmbiente();
  return memo;
}
