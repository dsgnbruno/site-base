export function gerarRobots(dominio: string): string {
  const d = (dominio ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!d) throw new Error('Site sem domínio: defina o domínio do site no painel antes de construir.');
  return `User-agent: *\nAllow: /\n\nSitemap: https://${d}/sitemap.xml\n`;
}
