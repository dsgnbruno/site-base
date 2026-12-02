// Formato dos dados devolvidos pela RPC `site_publicado` (supabase/migrations/007_sites.sql).

export type TipoConteudo = 'institucional' | 'servico_local' | 'post';
export type ModoSaida = 'vercel' | 'estatico';

export interface Tema {
  [chave: string]: unknown;
}

export interface DadosNegocio {
  telefone?: string;
  email?: string;
  whatsapp?: string;
  descricao?: string;
  logo?: string;
  imagem?: string;
  endereco?: { rua?: string; cidade?: string; uf?: string; cep?: string };
  redes?: string[];
  [chave: string]: unknown;
}

export interface Site {
  slug: string;
  nome: string;
  dominio: string | null;
  tema: Tema;
  dados_negocio: DadosNegocio;
  idioma: string;
  modo_saida: ModoSaida;
}

export interface Faq {
  pergunta: string;
  resposta: string;
}

export interface Conteudo {
  id: number;
  tipo: TipoConteudo;
  slug: string;
  titulo: string;
  descricao: string | null;
  corpo: string | null;
  capa_url: string | null;
  faq: Faq[] | null;
  palavra_chave: string | null;
  servico: string | null;
  cidade: string | null;
  personalizada: boolean;
  no_menu: boolean;
  ordem: number;
  relacionado_id: number | null;
  publicado_em: string | null;
  atualizado_em: string | null;
  idioma: string;
}

export interface PerfilPublico {
  contatos: Record<string, unknown>;
  chamadas: unknown[];
  servicos: string[];
  cidades: unknown[];
}

export interface Redirecionamento {
  de: string;
  para: string;
}

export interface SitePublicado {
  site: Site;
  perfil_publico: PerfilPublico;
  conteudos: Conteudo[];
  removidos: string[];
  redirecionamentos: Redirecionamento[];
}

export interface ItemBreadcrumb {
  nome: string;
  url: string;
}
