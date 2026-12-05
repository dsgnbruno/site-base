import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carregarDaPasta, lerArquivoConteudo } from '../src/pasta.ts';
import { carregarSiteDoAmbiente } from '../src/carregar.ts';

const SITE_YML = `site:
  slug: ana
  nome: Ana Estética
  dominio: anaestetica.com.br
  tema: { cor: '#111' }
  dados_negocio: { telefone: '11999990000' }
  idioma: pt-BR
  modo_saida: vercel
perfil_publico:
  contatos: { whatsapp: '11999990000' }
  chamadas: []
  servicos: [Limpeza de pele]
  cidades: [São Paulo]
`;

function montar(arquivos: Record<string, string>): string {
  const raiz = mkdtempSync(join(tmpdir(), 'pasta-'));
  for (const [caminho, texto] of Object.entries(arquivos)) {
    const p = join(raiz, caminho);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, texto);
  }
  return raiz;
}

const md = (cab: string, corpo = 'Texto.') => `---\n${cab}\n---\n${corpo}\n`;

describe('carregarDaPasta', () => {
  it('gera ativos, manda desativados para removidos, ignora rascunhos e lê redirecionamentos', async () => {
    const raiz = montar({
      'conteudo/site.yml': SITE_YML,
      'conteudo/institucional/sobre.md': md('titulo: Sobre\ndescricao: Quem somos', '# Sobre\n\nOlá.'),
      'conteudo/post/blog__velho.md': md('titulo: Velho\nativo: false'),
      'conteudo/post/blog__rascunho.md': md('titulo: Rascunho\nrascunho: true'),
      'conteudo/redirecionamentos.yml': '- de: /antigo\n  para: /sobre\n',
    });
    const r = await carregarDaPasta(join(raiz, 'conteudo'));
    expect(r.site.slug).toBe('ana');
    expect(r.perfil_publico.servicos).toEqual(['Limpeza de pele']);
    expect(r.conteudos.map((c) => c.slug)).toEqual(['sobre']);
    expect(r.conteudos[0]).toMatchObject({ tipo: 'institucional', titulo: 'Sobre', descricao: 'Quem somos', personalizada: false });
    expect(r.conteudos[0].corpo).toContain('Olá.');
    expect(r.removidos).toEqual(['blog/velho']);
    expect(r.redirecionamentos).toEqual([{ de: '/antigo', para: '/sobre' }]);
  });

  it('troca __ por / no slug e resolve "relacionado" para o id do alvo', async () => {
    const raiz = montar({
      'conteudo/site.yml': SITE_YML,
      'conteudo/servico_local/servicos__limpeza.md': md('titulo: Limpeza\nservico: Limpeza\ncidade: São Paulo'),
      'conteudo/post/blog__dicas.md': md('titulo: Dicas\nrelacionado: servicos/limpeza'),
    });
    const r = await carregarDaPasta(join(raiz, 'conteudo'));
    const servico = r.conteudos.find((c) => c.slug === 'servicos/limpeza')!;
    const post = r.conteudos.find((c) => c.slug === 'blog/dicas')!;
    expect(servico.tipo).toBe('servico_local');
    expect(post.relacionado_id).toBe(servico.id);
    expect(new Set(r.conteudos.map((c) => c.id)).size).toBe(2);
  });

  it('YAML quebrado: falha citando o arquivo', async () => {
    const raiz = montar({ 'conteudo/site.yml': SITE_YML, 'conteudo/post/x.md': md('titulo: [aberto') });
    await expect(carregarDaPasta(join(raiz, 'conteudo'))).rejects.toThrow(/Não foi possível ler o conteúdo do site: .*post\/x\.md/);
  });

  it('sem titulo: falha citando o campo e o arquivo', async () => {
    const raiz = montar({ 'conteudo/site.yml': SITE_YML, 'conteudo/post/x.md': md('descricao: sem título') });
    await expect(carregarDaPasta(join(raiz, 'conteudo'))).rejects.toThrow(/titulo.*post\/x\.md|post\/x\.md.*titulo/);
  });

  it('lerArquivoConteudo separa cabeçalho e corpo', () => {
    const r = lerArquivoConteudo(md('titulo: A\nfaq:\n  - pergunta: P?\n    resposta: R.', 'Corpo'), 'a.md');
    expect(r.cabecalho.titulo).toBe('A');
    expect(r.cabecalho.faq).toEqual([{ pergunta: 'P?', resposta: 'R.' }]);
    expect(r.corpo.trim()).toBe('Corpo');
  });
});

describe('carregarSiteDoAmbiente com pasta', () => {
  it('SITE_CONTEUDO_ARQUIVO tem prioridade sobre a pasta', async () => {
    const raiz = montar({
      'conteudo/site.yml': SITE_YML,
      'dados.json': JSON.stringify({ site: { slug: 'do-arquivo' }, conteudos: [] }),
    });
    const r = await carregarSiteDoAmbiente({ SITE_CONTEUDO_ARQUIVO: join(raiz, 'dados.json') }, { raiz });
    expect(r.site.slug).toBe('do-arquivo');
  });
  it('só a pasta: usa a pasta (SITE_CONTEUDO_PASTA ou conteudo/)', async () => {
    const raiz = montar({ 'conteudo/site.yml': SITE_YML, 'outra/site.yml': SITE_YML.replace('slug: ana', 'slug: outra') });
    expect((await carregarSiteDoAmbiente({}, { raiz })).site.slug).toBe('ana');
    expect((await carregarSiteDoAmbiente({ SITE_CONTEUDO_PASTA: 'outra' }, { raiz })).site.slug).toBe('outra');
  });
  it('nem arquivo, nem pasta, nem variáveis: a mesma mensagem de hoje', async () => {
    const raiz = montar({});
    await expect(carregarSiteDoAmbiente({}, { raiz })).rejects.toThrow(/faltam variáveis de ambiente/);
  });
});
