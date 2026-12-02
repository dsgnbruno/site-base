import { pngCapa } from '@brunofaria/site-base/capa';
import { caminhosCapas } from '@brunofaria/site-base/rotas';
import { siteAtual } from '@brunofaria/site-base/site';
import type { APIContext } from 'astro';

export async function getStaticPaths() {
  return caminhosCapas(await siteAtual());
}

export async function GET({ props }: APIContext) {
  const sp = await siteAtual();
  const png = await pngCapa(props.conteudo.titulo, sp.site.tema);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
}
