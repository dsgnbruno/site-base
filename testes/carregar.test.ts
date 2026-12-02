import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carregarSite, carregarSiteDoAmbiente } from '../src/carregar.ts';
import { sitePublicado } from './fixtures.ts';

const base = { supabaseUrl: 'https://x.supabase.co', chavePublica: 'sb_publishable_abc', token: 'tok' };
const resp = (status: number, corpo: string) => async () => new Response(corpo, { status });

describe('carregarSite', () => {
  it('rejeita em erro HTTP 500', async () => {
    await expect(carregarSite({ ...base, fetch: resp(500, 'erro') as typeof fetch })).rejects.toThrow(
      'Não foi possível ler o conteúdo do site',
    );
  });
  it('rejeita JSON inválido', async () => {
    await expect(carregarSite({ ...base, fetch: resp(200, 'nao-json') as typeof fetch })).rejects.toThrow(
      'Não foi possível ler o conteúdo do site',
    );
  });
  it('rejeita 200 sem site', async () => {
    await expect(carregarSite({ ...base, fetch: resp(200, '{"conteudos":[]}') as typeof fetch })).rejects.toThrow(
      'Não foi possível ler o conteúdo do site',
    );
  });
  it('rejeita quando a rede falha', async () => {
    const f = (async () => {
      throw new Error('ECONNRESET');
    }) as typeof fetch;
    await expect(carregarSite({ ...base, fetch: f })).rejects.toThrow(/Não foi possível ler o conteúdo do site: .*ECONNRESET/);
  });
  it('devolve o objeto e envia a requisição correta', async () => {
    const dados = sitePublicado([]);
    let visto: { url: string; init: RequestInit } | undefined;
    const f = (async (url: string, init: RequestInit) => {
      visto = { url, init };
      return new Response(JSON.stringify(dados), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await carregarSite({ ...base, supabaseUrl: 'https://x.supabase.co/', fetch: f });
    expect(r.site.slug).toBe('clinica-exemplo');
    expect(visto!.url).toBe('https://x.supabase.co/rest/v1/rpc/site_publicado');
    expect(visto!.init.method).toBe('POST');
    expect(JSON.parse(visto!.init.body as string)).toEqual({ p_token: 'tok' });
    const h = visto!.init.headers as Record<string, string>;
    expect(h.apikey).toBe('sb_publishable_abc');
    expect(h.Authorization).toBeUndefined();
  });
  it('usa Authorization Bearer só para chave JWT (eyJ...)', async () => {
    let h: Record<string, string> = {};
    const f = (async (_u: string, init: RequestInit) => {
      h = init.headers as Record<string, string>;
      return new Response(JSON.stringify(sitePublicado([])), { status: 200 });
    }) as unknown as typeof fetch;
    await carregarSite({ ...base, chavePublica: 'eyJabc.def', fetch: f });
    expect(h.Authorization).toBe('Bearer eyJabc.def');
  });
});

describe('carregarSiteDoAmbiente', () => {
  it('lê de SITE_CONTEUDO_ARQUIVO', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-'));
    const arq = join(dir, 'c.json');
    writeFileSync(arq, JSON.stringify(sitePublicado([])));
    const r = await carregarSiteDoAmbiente({ SITE_CONTEUDO_ARQUIVO: arq });
    expect(r.site.nome).toBe('Clínica Exemplo');
  });
  it('arquivo sem site ⇒ lança', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-'));
    const arq = join(dir, 'c.json');
    writeFileSync(arq, '{}');
    await expect(carregarSiteDoAmbiente({ SITE_CONTEUDO_ARQUIVO: arq })).rejects.toThrow(
      'Não foi possível ler o conteúdo do site',
    );
  });
  it('lista o que falta', async () => {
    await expect(carregarSiteDoAmbiente({ SUPABASE_URL: 'https://x' })).rejects.toThrow(/SUPABASE_KEY.*SITE_BUILD_TOKEN/);
  });
});
