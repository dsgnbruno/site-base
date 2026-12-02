import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import { carregarSiteDoAmbiente } from '@brunofaria/site-base/carregar';
import { integracaoSiteBase } from '@brunofaria/site-base/integracao';

// Sem SITE_CONTEUDO_ARQUIVO nem SUPABASE_URL/SUPABASE_KEY/SITE_BUILD_TOKEN (ou com o banco fora do ar) isto lança
// e a construção falha: a Vercel mantém o deploy anterior.
const conteudo = await carregarSiteDoAmbiente();

export default defineConfig({
  site: `https://${conteudo.site.dominio}`,
  // modo "vercel": adaptador estático (gera .vercel/output para os 308/410); modo "estatico": só dist/
  adapter: conteudo.site.modo_saida === 'vercel' ? vercel() : undefined,
  integrations: [integracaoSiteBase({ conteudo })],
});
