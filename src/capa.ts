import type { Tema } from './tipos.ts';
import { coresDoTema, fonteSegura, FONTE_PADRAO } from './tema.ts';

const LARGURA = 1200;
const ALTURA = 630;
const MAX_LINHAS = 3;
const MAX_CARACTERES = 24; // por linha, a ~76 px

function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function quebrar(titulo: string): string[] {
  const palavras = titulo.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const linhas: string[] = [];
  let atual = '';
  for (const p of palavras) {
    if (atual && (atual + ' ' + p).length > MAX_CARACTERES) {
      linhas.push(atual);
      atual = p;
    } else atual = atual ? `${atual} ${p}` : p;
  }
  if (atual) linhas.push(atual);
  if (linhas.length <= MAX_LINHAS) return linhas;
  const ficam = linhas.slice(0, MAX_LINHAS);
  ficam[MAX_LINHAS - 1] = ficam[MAX_LINHAS - 1].slice(0, MAX_CARACTERES - 1).replace(/[\s,;:.-]+$/, '') + '…';
  return ficam;
}

/** Capa 1200×630 para posts/páginas sem imagem própria. Cores do tema; título em até 3 linhas. */
export function svgCapa(titulo: string, tema: Tema): string {
  const c = coresDoTema(tema ?? {});
  const fonte = esc(fonteSegura(tema?.fonte_titulo, FONTE_PADRAO)).replace(/&quot;/g, "'");
  const linhas = quebrar(titulo);
  const alturaLinha = 92;
  const topo = (ALTURA - linhas.length * alturaLinha) / 2 + alturaLinha * 0.75;
  const texto = linhas.map((l, i) => `<tspan x="90" y="${Math.round(topo + i * alturaLinha)}">${esc(l)}</tspan>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="${ALTURA}" viewBox="0 0 ${LARGURA} ${ALTURA}">` +
    `<rect width="${LARGURA}" height="${ALTURA}" fill="${c.fundo}"/>` +
    `<rect width="24" height="${ALTURA}" fill="${c.primaria}"/>` +
    `<rect x="90" y="${ALTURA - 70}" width="160" height="10" fill="${c.primaria}"/>` +
    `<text font-family="${fonte}" font-size="76" font-weight="700" fill="${c.texto}">${texto}</text>` +
    `</svg>`
  );
}

/** PNG (Buffer) da capa, via sharp. */
export async function pngCapa(titulo: string, tema: Tema): Promise<Buffer> {
  let sharp: typeof import('sharp');
  try {
    sharp = (await import('sharp')).default;
  } catch (e) {
    throw new Error(
      `Não foi possível carregar o sharp para gerar a capa PNG (${e instanceof Error ? e.message : String(e)}). ` +
        'Confira se a dependência "sharp" foi instalada para esta plataforma.',
    );
  }
  return sharp(Buffer.from(svgCapa(titulo, tema))).resize(LARGURA, ALTURA).png().toBuffer();
}
