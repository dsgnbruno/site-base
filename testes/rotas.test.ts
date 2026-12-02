import { describe, expect, it } from 'vitest';
import { caminhosEstaticos, relacionados } from '../src/rotas.ts';
import { conteudo, sitePublicado } from './fixtures.ts';

describe('caminhosEstaticos', () => {
  it('ignora personalizada', () => {
    const sp = sitePublicado([
      conteudo({ id: 1, tipo: 'institucional', slug: 'sobre' }),
      conteudo({ id: 2, tipo: 'institucional', slug: 'contato', personalizada: true }),
      conteudo({ id: 3, tipo: 'servico_local', slug: 'implante-sp' }),
    ]);
    const c = caminhosEstaticos(sp);
    expect(c.map((x) => x.params.slug)).toEqual(['sobre', 'implante-sp']);
    expect(c[0].props.conteudo.id).toBe(1);
  });
});

describe('relacionados', () => {
  const servico = conteudo({ id: 10, tipo: 'servico_local', slug: 'implante-sp', servico: 'Implante', palavra_chave: 'implante dentário' });
  const posts = Array.from({ length: 6 }, (_, i) => conteudo({ id: i + 1 }));
  it('no máximo 3 e sem o próprio', () => {
    const sp = sitePublicado([servico, ...posts]);
    const r = relacionados(sp, posts[0]);
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r.find((x) => x.id === 1)).toBeUndefined();
  });
  it('post: relacionado_id primeiro', () => {
    const p = conteudo({ id: 20, relacionado_id: 10 });
    const sp = sitePublicado([...posts, servico, p]);
    expect(relacionados(sp, p)[0].id).toBe(10);
  });
  it('serviço: posts que apontam para ele primeiro', () => {
    const apontando = conteudo({ id: 30, relacionado_id: 10 });
    const sp = sitePublicado([servico, ...posts, apontando]);
    expect(relacionados(sp, servico)[0].id).toBe(30);
  });
  it('depois por palavra-chave/serviço', () => {
    const p = conteudo({ id: 40, titulo: 'Implante dentário: guia', palavra_chave: 'implante dentário' });
    const sp = sitePublicado([...posts, p, servico]);
    expect(relacionados(sp, servico)[0].id).toBe(40);
  });
  it('n personalizado', () => {
    const sp = sitePublicado([servico, ...posts]);
    expect(relacionados(sp, servico, 5).length).toBe(5);
  });
});
