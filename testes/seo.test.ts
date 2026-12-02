import { describe, expect, it } from 'vitest';
import { jsonLdArtigo, jsonLdBreadcrumb, jsonLdFaq, jsonLdNegocio, metaTags } from '../src/seo.ts';
import { conteudo, site } from './fixtures.ts';

const longo = 'palavra '.repeat(40).trim();

describe('metaTags', () => {
  it('acrescenta | nome do site quando cabe', () => {
    const m = metaTags({ titulo: 'Clareamento', descricao: 'd', url: '/clareamento', tipo: 'website', site });
    expect(m.title).toBe('Clareamento | Clínica Exemplo');
  });
  it('título nunca passa de 60 caracteres', () => {
    const m = metaTags({ titulo: longo, descricao: 'd', url: '/x', tipo: 'website', site });
    expect(m.title.length).toBeLessThanOrEqual(60);
    const m2 = metaTags({ titulo: 'T'.repeat(45), descricao: 'd', url: '/x', tipo: 'website', site });
    expect(m2.title.length).toBeLessThanOrEqual(60);
    expect(m2.title).not.toContain('|');
  });
  it('descrição cortada em 155 no fim de palavra', () => {
    const m = metaTags({ titulo: 't', descricao: longo, url: '/x', tipo: 'website', site });
    const d = m.meta.find((x) => x.name === 'description')!.content;
    expect(d.length).toBeLessThanOrEqual(155);
    expect(d.endsWith('palavra')).toBe(true);
  });
  it('canonical sem barra final e com o domínio', () => {
    expect(metaTags({ titulo: 't', descricao: 'd', url: '/blog/x/', tipo: 'article', site }).canonical).toBe(
      'https://clinicaexemplo.com.br/blog/x',
    );
    expect(metaTags({ titulo: 't', descricao: 'd', url: '/', tipo: 'website', site }).canonical).toBe(
      'https://clinicaexemplo.com.br',
    );
    expect(metaTags({ titulo: 't', descricao: 'd', url: 'https://clinicaexemplo.com.br/a/', tipo: 'website', site }).canonical).toBe(
      'https://clinicaexemplo.com.br/a',
    );
  });
  it('og, twitter, imagem e publicadoEm', () => {
    const m = metaTags({
      titulo: 't', descricao: 'd', url: '/a', tipo: 'article', imagem: '/capas/a.png',
      publicadoEm: '2026-11-01T00:00:00Z', site,
    });
    const g = (k: string) => m.meta.find((x) => x.property === k || x.name === k)?.content;
    expect(g('og:type')).toBe('article');
    expect(g('og:url')).toBe('https://clinicaexemplo.com.br/a');
    expect(g('og:image')).toBe('https://clinicaexemplo.com.br/capas/a.png');
    expect(g('article:published_time')).toBe('2026-11-01T00:00:00Z');
    expect(g('twitter:card')).toBe('summary_large_image');
    expect(g('og:locale')).toBe('pt_BR');
  });
});

describe('JSON-LD', () => {
  it('jsonLdFaq([]) é null', () => {
    expect(jsonLdFaq([])).toBeNull();
    expect(jsonLdFaq(undefined)).toBeNull();
  });
  it('jsonLdFaq com itens', () => {
    const j = jsonLdFaq([{ pergunta: 'P?', resposta: 'R.' }])!;
    expect(j['@type']).toBe('FAQPage');
    expect((j.mainEntity as any[])[0].acceptedAnswer.text).toBe('R.');
  });
  it('negócio', () => {
    const j = jsonLdNegocio(site);
    expect(j['@type']).toBe('LocalBusiness');
    expect(j.url).toBe('https://clinicaexemplo.com.br');
    expect(j.telephone).toBe('+55 11 99999-0000');
  });
  it('artigo', () => {
    const j = jsonLdArtigo(conteudo({ id: 1, titulo: 'T', slug: 'blog/t' }), site);
    expect(j['@type']).toBe('Article');
    expect(j.mainEntityOfPage).toBe('https://clinicaexemplo.com.br/blog/t');
    expect(j.datePublished).toBe('2026-11-01T00:00:00Z');
  });
  it('breadcrumb', () => {
    const j = jsonLdBreadcrumb([{ nome: 'Início', url: 'https://a.com' }, { nome: 'Blog', url: 'https://a.com/blog' }]);
    expect((j.itemListElement as any[])[1].position).toBe(2);
  });
});
