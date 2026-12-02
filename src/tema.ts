import type { Tema } from './tipos.ts';

const COR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9a-z.,%\s/-]{1,60}\))$/i;

/** Só aceita cores simples (hex, rgb(), hsl()); qualquer outra coisa vira o padrão. O tema vem do banco: nunca vai cru para CSS/SVG. */
export function corSegura(v: unknown, padrao: string): string {
  return typeof v === 'string' && COR.test(v.trim()) ? v.trim() : padrao;
}

const FONTE = /^[\w\s,'"-]{1,120}$/;
export function fonteSegura(v: unknown, padrao: string): string {
  return typeof v === 'string' && FONTE.test(v.trim()) ? v.trim() : padrao;
}

export const PADRAO_TEMA = { primaria: '#1d4ed8', fundo: '#ffffff', texto: '#1f2937', destaque: '#f3f4f6' };
export const FONTE_PADRAO = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

export function coresDoTema(tema: Tema) {
  return {
    primaria: corSegura(tema.cor_primaria, PADRAO_TEMA.primaria),
    fundo: corSegura(tema.cor_fundo, PADRAO_TEMA.fundo),
    texto: corSegura(tema.cor_texto, PADRAO_TEMA.texto),
    destaque: corSegura(tema.cor_destaque, PADRAO_TEMA.destaque),
  };
}

/** Bloco `:root{...}` com as propriedades `--cor-*` e `--fonte-*`. */
export function cssDoTema(tema: Tema): string {
  const c = coresDoTema(tema);
  const corpo = fonteSegura(tema.fonte_corpo, FONTE_PADRAO);
  const titulo = fonteSegura(tema.fonte_titulo, corpo);
  return `:root{--cor-primaria:${c.primaria};--cor-fundo:${c.fundo};--cor-texto:${c.texto};--cor-destaque:${c.destaque};--fonte-corpo:${corpo};--fonte-titulo:${titulo}}`;
}

/** Folha de fontes do tema: só Google Fonts (https://fonts.googleapis.com/...). */
export function urlFontes(tema: Tema): string | null {
  const u = tema.fonte_url;
  return typeof u === 'string' && /^https:\/\/fonts\.googleapis\.com\/[\w?=&:%+,;@./-]+$/.test(u) ? u : null;
}

export interface LinkMenu {
  texto: string;
  url: string;
}

/** Links extras do tema (`tema.links`: [{ texto, url }]). */
export function linksDoTema(tema: Tema): LinkMenu[] {
  const l = tema.links;
  if (!Array.isArray(l)) return [];
  const saida: LinkMenu[] = [];
  for (const it of l) {
    const o = it as Record<string, unknown>;
    const texto = typeof o?.texto === 'string' ? o.texto : typeof o?.rotulo === 'string' ? o.rotulo : '';
    const url = typeof o?.url === 'string' ? o.url : typeof o?.href === 'string' ? o.href : '';
    if (texto && url) saida.push({ texto, url });
  }
  return saida;
}
