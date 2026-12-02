import { postsOrdenados } from './rotas.ts';
import { origemDoSite, urlAbsoluta } from './seo.ts';
import type { Conteudo, SitePublicado } from './tipos.ts';

const linha = (sp: SitePublicado, c: Conteudo) => {
  const d = (c.descricao ?? '').replace(/\s+/g, ' ').trim();
  return `- [${c.titulo.replace(/[\[\]]/g, '')}](${urlAbsoluta(sp.site, c.slug)})${d ? `: ${d}` : ''}`;
};

/** llms.txt (https://llmstxt.org): resumo do site e lista de páginas e posts publicados. */
export function gerarLlms(sp: SitePublicado): string {
  if (!origemDoSite(sp.site)) throw new Error('Site sem domínio: defina o domínio do site no painel antes de construir.');
  const removidos = new Set(sp.removidos);
  const ativos = sp.conteudos.filter((c) => !removidos.has(c.slug));
  const paginas = ativos.filter((c) => c.tipo !== 'post');
  const posts = postsOrdenados({ ...sp, conteudos: ativos });
  const resumo = String(sp.site.dados_negocio?.descricao ?? '').replace(/\s+/g, ' ').trim();
  const partes = [`# ${sp.site.nome}`, ...(resumo ? [`> ${resumo}`] : [])];
  if (paginas.length) partes.push(`## Páginas\n\n${paginas.map((c) => linha(sp, c)).join('\n')}`);
  if (posts.length) partes.push(`## Blog\n\n${posts.map((c) => linha(sp, c)).join('\n')}`);
  return partes.join('\n\n') + '\n';
}
