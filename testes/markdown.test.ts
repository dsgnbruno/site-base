import { describe, expect, it } from 'vitest';
import { renderizarMarkdown } from '../src/markdown.ts';

describe('renderizarMarkdown', () => {
  it('não deixa HTML bruto passar', () => {
    const h = renderizarMarkdown('<script>x</script>');
    expect(h).not.toContain('<script');
  });
  it('bloqueia javascript: em links', () => {
    const h = renderizarMarkdown('[a](javascript:alert(1))');
    expect(h).not.toContain('href="javascript:');
    expect(h).not.toContain('<a');
    expect(h).toContain('a');
  });
  it('bloqueia data: e vbscript:', () => {
    expect(renderizarMarkdown('[a](data:text/html;base64,AAA)')).not.toContain('href');
    expect(renderizarMarkdown('[a](vbscript:x)')).not.toContain('href');
  });
  it('link externo recebe rel noopener e target _blank', () => {
    const h = renderizarMarkdown('[a](https://exemplo.com/x)');
    expect(h).toContain('href="https://exemplo.com/x"');
    expect(h).toContain('rel="noopener"');
    expect(h).toContain('target="_blank"');
  });
  it('linkify também recebe rel noopener', () => {
    expect(renderizarMarkdown('veja https://exemplo.com')).toContain('rel="noopener"');
  });
  it('permite mailto, tel, relativo e âncora sem rel', () => {
    for (const u of ['mailto:a@b.com', 'tel:+5511999990000', '/servicos/x', '../x', '#topo']) {
      const h = renderizarMarkdown(`[a](${u})`);
      expect(h).toContain(`href="${u}"`);
      expect(h).not.toContain('rel=');
      expect(h).not.toContain('target=');
    }
  });
  it('typographer ligado', () => {
    expect(renderizarMarkdown('"oi"')).toContain('“oi”');
  });
});
