import type { Conteudo, SitePublicado } from './tipos.ts';

/** Um caminho por conteúdo publicado que não é página personalizada (essas vivem no código do site). */
export function caminhosEstaticos(sp: SitePublicado): { params: { slug: string }; props: { conteudo: Conteudo } }[] {
  return sp.conteudos
    .filter((c) => !c.personalizada)
    .map((c) => ({ params: { slug: c.slug }, props: { conteudo: c } }));
}

function normalizar(t: string | null | undefined): string {
  return (t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function palavras(t: string | null | undefined): string[] {
  return normalizar(t)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 3);
}

function pontuacao(base: Conteudo, outro: Conteudo): number {
  let p = 0;
  const bs = normalizar(base.servico);
  if (bs && bs === normalizar(outro.servico)) p += 3;
  const bk = normalizar(base.palavra_chave);
  const ok = normalizar(outro.palavra_chave);
  if (bk && ok && bk === ok) p += 4;
  const alvo = new Set([...palavras(base.palavra_chave), ...palavras(base.servico)]);
  if (alvo.size) {
    const texto = new Set([...palavras(outro.palavra_chave), ...palavras(outro.servico), ...palavras(outro.titulo)]);
    for (const w of alvo) if (texto.has(w)) p += 1;
  }
  return p;
}

/** post → o conteúdo a que aponta; serviço → posts que apontam para ele; depois por palavra-chave/serviço. */
export function relacionados(sp: SitePublicado, conteudo: Conteudo, n = 3): Conteudo[] {
  const outros = sp.conteudos.filter((c) => c.id !== conteudo.id && !(c.tipo === 'institucional' && conteudo.tipo !== 'institucional'));
  const escolhidos: Conteudo[] = [];
  const usar = (c: Conteudo | undefined) => {
    if (c && !escolhidos.includes(c) && c.id !== conteudo.id) escolhidos.push(c);
  };

  if (conteudo.relacionado_id != null) usar(outros.find((c) => c.id === conteudo.relacionado_id));
  outros.filter((c) => c.relacionado_id === conteudo.id).forEach(usar);

  const restante = outros
    .filter((c) => !escolhidos.includes(c))
    .map((c, i) => ({ c, p: pontuacao(conteudo, c), i }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i);
  restante.forEach((x) => usar(x.c));

  // Sem afinidade suficiente: completa com o mesmo tipo e depois com o restante, na ordem do site.
  if (escolhidos.length < n) {
    outros.filter((c) => c.tipo === conteudo.tipo).forEach(usar);
    outros.forEach(usar);
  }
  return escolhidos.slice(0, Math.max(0, n));
}
