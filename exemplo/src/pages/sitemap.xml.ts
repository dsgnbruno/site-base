import { siteAtual } from '@brunofaria/site-base/site';
import { gerarSitemap } from '@brunofaria/site-base/sitemap';

export async function GET() {
  // Páginas personalizadas (feitas no código do site, fora do banco) entram em `extras`.
  return new Response(gerarSitemap(await siteAtual(), []), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
