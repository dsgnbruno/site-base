import { gerarRobots } from '@brunofaria/site-base/robots';
import { siteAtual } from '@brunofaria/site-base/site';

export async function GET() {
  return new Response(gerarRobots((await siteAtual()).site.dominio ?? ''), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
