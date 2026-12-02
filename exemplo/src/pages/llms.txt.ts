import { gerarLlms } from '@brunofaria/site-base/llms';
import { siteAtual } from '@brunofaria/site-base/site';

export async function GET() {
  return new Response(gerarLlms(await siteAtual()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
