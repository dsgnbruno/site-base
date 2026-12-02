import type { Conteudo, Site, SitePublicado } from '../src/tipos.ts';

export const site: Site = {
  slug: 'clinica-exemplo',
  nome: 'Clínica Exemplo',
  dominio: 'clinicaexemplo.com.br',
  tema: {},
  dados_negocio: { telefone: '+55 11 99999-0000', endereco: { cidade: 'São Paulo', uf: 'SP' } },
  idioma: 'pt-BR',
  modo_saida: 'vercel',
};

export function conteudo(p: Partial<Conteudo> & { id: number }): Conteudo {
  return {
    tipo: 'post',
    slug: `blog/post-${p.id}`,
    titulo: `Post ${p.id}`,
    descricao: null,
    corpo: '',
    capa_url: null,
    faq: [],
    palavra_chave: null,
    servico: null,
    cidade: null,
    personalizada: false,
    no_menu: false,
    ordem: 0,
    relacionado_id: null,
    publicado_em: '2026-11-01T00:00:00Z',
    atualizado_em: '2026-11-02T00:00:00Z',
    idioma: 'pt-BR',
    ...p,
  };
}

export function sitePublicado(conteudos: Conteudo[]): SitePublicado {
  return {
    site,
    perfil_publico: { contatos: {}, chamadas: [], servicos: [], cidades: [] },
    conteudos,
    removidos: [],
    redirecionamentos: [],
  };
}
