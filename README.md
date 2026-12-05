# @brunofaria/site-base

Base compartilhada dos sites de clientes (Astro 5). Traz a camada de dados (leitura do conteúdo publicado no banco, Markdown seguro, SEO) e a camada de páginas (layout, blog, sitemap, `robots.txt`, `llms.txt`, capas, rastreador de visitas e páginas removidas com 410). O código não contém segredos.

## Instalação

No `package.json` do site (projeto Astro 5; testado no Node 22; a Vercel usa a versão configurada no projeto (hoje 26.x)):

```json
"dependencies": {
  "@brunofaria/site-base": "github:dsgnbruno/site-base#<sha>",
  "@astrojs/vercel": "9.0.5",
  "astro": "5.18.2"
}
```

Fixe sempre o commit completo (`github:dsgnbruno/site-base#<sha>`, 40 caracteres), ou uma tag, se existir (`#v0.2.0`). Para achar o SHA: `git ls-remote https://github.com/dsgnbruno/site-base main` (o último commit de `main`), ou no GitHub, na lista de commits, o botão de copiar o SHA completo; num clone, `git rev-parse HEAD`. Nunca use só `#main`: a construção mudaria sem aviso.

O repositório é público, então a Vercel instala sem token. O pacote é distribuído como fonte (`.ts` e `.astro`); a integração `integracaoSiteBase` configura o Vite para compilá-los a partir de `node_modules` (`vite.ssr.noExternal`). Isso foi verificado com o pacote instalado de um tarball (`npm pack`), não só por symlink: veja `testes/build.test.ts`. `@astrojs/vercel` só é necessário no modo de saída `vercel`.

## Como um site usa o pacote

`astro.config.mjs`:

```js
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import { carregarSiteDoAmbiente } from '@brunofaria/site-base/carregar';
import { integracaoSiteBase } from '@brunofaria/site-base/integracao';

const conteudo = await carregarSiteDoAmbiente(); // lança se o banco falhar: a construção falha

export default defineConfig({
  site: `https://${conteudo.site.dominio}`,
  adapter: conteudo.site.modo_saida === 'vercel' ? vercel() : undefined,
  integrations: [integracaoSiteBase({ conteudo })],
});
```

Páginas que o site cria (copie de `exemplo/src/pages/`; cada uma tem poucas linhas):

| Arquivo | Conteúdo |
| --- | --- |
| `index.astro` | início (página própria do site, usa `<Base>`) |
| `[...slug].astro` | `PaginaConteudo` + `getStaticPaths` com `caminhosConteudo` (só institucional e serviço local) |
| `blog/index.astro` | `PaginaBlog` (página 1) |
| `blog/pagina/[n].astro` | `PaginaBlog` + `caminhosPaginasBlog` (12 posts por página) |
| `blog/[...slug].astro` | `PaginaPost` + `caminhosPosts` (o slug do post no banco é `blog/{x}`) |
| `sitemap.xml.ts`, `llms.txt.ts`, `robots.txt.ts` | endpoints que chamam `gerarSitemap`, `gerarLlms`, `gerarRobots` |
| `capas/[...slug].png.ts` | capa PNG 1200×630 com `pngCapa` (conteúdos sem `capa_url`) |

Nenhuma rota é gerada duas vezes: `[...slug]` não renderiza posts, e o blog só renderiza posts. Endereços reservados pela base derrubam a construção com erro claro: páginas institucionais/serviço local com slug `blog`, `blog/...`, `capas`, `capas/...` ou `410`, e posts `blog/pagina/...` (colidem com a paginação). Páginas feitas no código do site (`personalizada`) não entram em nenhuma rota do pacote; passe os endereços delas em `gerarSitemap(sp, ['/contato'])`.

A página `/410` (`Pagina410`) é injetada pela integração no modo `vercel` e gravada como arquivo `410.html`, com `noindex`.

## Variáveis de ambiente

| Variável | Para quê |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_KEY` | chave publicável (pública) |
| `SITE_BUILD_TOKEN` | token do próprio site (no banco só existe o hash SHA-256) |
| `SITE_CONTEUDO_ARQUIVO` | opcional: caminho de um JSON com o conteúdo; quando definido, nada é lido do banco (testes e construção offline) |
| `SITE_CONTEUDO_PASTA` | opcional: pasta do conteúdo no repositório (padrão `conteudo`); se tiver `site.yml`, o site é construído dela e o banco não é lido |

Se a leitura falhar, a função lança `Error('Não foi possível ler o conteúdo do site: <motivo>')` e a construção falha: a Vercel mantém o deploy anterior. Nunca se publica um site com conteúdo vazio por erro. Conteúdo que também esteja em `removidos` (ou com `status` diferente de `publicado`) é descartado na leitura.

## Páginas removidas e redirecionamentos (`modo_saida`)

- `vercel`: o site usa `@astrojs/vercel` (estático). No `astro:build:done` a integração acrescenta a `.vercel/output/config.json`, antes de `{"handle":"filesystem"}`, `308` para cada redirecionamento e `410` (`dest: /410.html`) para cada slug removido.
- `estatico`: nada é alterado. O conteúdo removido simplesmente não é gerado e a URL passa a dar 404.

O Menu é formado pelas páginas institucionais com `no_menu`, pelos links do tema (`tema.links`: `[{ texto, url }]`) e por "Blog" quando há posts. O tema usa `cor_primaria`, `cor_fundo`, `cor_texto`, `cor_destaque`, `fonte_corpo`, `fonte_titulo` e `fonte_url` (só Google Fonts); valores inválidos viram o padrão (o tema vem do banco e nunca vai cru para CSS/SVG).

## Rastreador de visitas

`scriptRastreador(slug, endpoint = 'https://brunofaria.com/api/t')` é um script inline mínimo (sem arquivo externo, sem cookies). Mesmo protocolo de `js/site.js` + `api/t.js` do site do Bruno: `{ s, u, r, us, um, uc, e, v, site }` (sessão em `sessionStorage` `bf_s`, `u` = caminho, `r` = origem do referrer, `e`/`v` = evento e valor), enviado como `text/plain` por `navigator.sendBeacon` (ou `fetch` com `keepalive`). Não roda em `localhost`. Registra também `whatsapp_click`.

## API

```ts
import { carregarSite, carregarSiteDoAmbiente } from '@brunofaria/site-base/carregar';
import { siteAtual } from '@brunofaria/site-base/site';               // reaproveita o conteúdo lido no astro.config (uma leitura por construção)
import { renderizarMarkdown, urlPermitida } from '@brunofaria/site-base/markdown';
import { metaTags, serializarJsonLd, jsonLdNegocio, jsonLdArtigo, jsonLdFaq, jsonLdBreadcrumb } from '@brunofaria/site-base/seo';
import { caminhosEstaticos, caminhosConteudo, caminhosPosts, caminhosPaginasBlog, caminhosCapas, paginasDoBlog, relacionados, urlDaCapa } from '@brunofaria/site-base/rotas';
import { gerarSitemap } from '@brunofaria/site-base/sitemap';
import { gerarLlms } from '@brunofaria/site-base/llms';
import { gerarRobots } from '@brunofaria/site-base/robots';
import { svgCapa, pngCapa } from '@brunofaria/site-base/capa';
import { integracaoSiteBase, aplicarRotasVercel } from '@brunofaria/site-base/integracao';
import { scriptRastreador } from '@brunofaria/site-base/rastreador';
import Base from '@brunofaria/site-base/componentes/Base.astro';  // Cabecalho, Rodape, ChamadaWhatsApp, Faq, ListaPosts, Breadcrumb
import PaginaConteudo from '@brunofaria/site-base/paginas/PaginaConteudo.astro'; // PaginaBlog, PaginaPost, Pagina410
```

- `carregarSite({ supabaseUrl, chavePublica, token, fetch? })`: `POST {supabaseUrl}/rest/v1/rpc/site_publicado` com `{ "p_token": token }` (tempo limite de 10 s). Lança em erro de rede, HTTP, JSON inválido ou `site` ausente.
- `carregarSiteDoAmbiente(env = process.env)`: usa `SITE_CONTEUDO_ARQUIVO`; senão a pasta `conteudo/` (se tiver `site.yml`); senão `SUPABASE_URL` + `SUPABASE_KEY` + `SITE_BUILD_TOKEN`.
- `carregarDaPasta(pasta)` (`@brunofaria/site-base/pasta`): lê o conteúdo de arquivos do repositório.

### Conteúdo em arquivos (`conteudo/`)

```
conteudo/site.yml                    site (slug, nome, dominio, tema, dados_negocio, idioma, modo_saida) e perfil_publico
conteudo/perfil.yml                  perfil do cliente, usado pelas skills (não entra no site)
conteudo/institucional/sobre.md      um arquivo por página; a barra do endereço vira __ no nome
conteudo/servico_local/servicos__limpeza.md
conteudo/post/blog__dicas.md
conteudo/redirecionamentos.yml       - { de: /antigo, para: /novo }
```

Cada `.md` tem um cabeçalho YAML entre linhas `---` e o corpo em Markdown. Campos: `titulo` (obrigatório),
`descricao`, `slug` (opcional; padrão = nome do arquivo), `capa_url`, `faq` (lista de `pergunta`/`resposta`),
`palavra_chave`, `servico`, `cidade`, `personalizada`, `no_menu`, `ordem`, `relacionado` (slug de outro conteúdo),
`publicado_em`, `atualizado_em`, `idioma`, `ativo` (padrão `true`; `false` = página removida, responde como
removida) e `rascunho` (padrão `false`; `true` = não é gerado). Cabeçalho inválido ou sem `titulo` para a
construção com o nome do arquivo (a Vercel mantém o deploy anterior).
- `renderizarMarkdown(md)`: `markdown-it` com `html: false`, `linkify`, `typographer`. Só links http(s), `mailto:`, `tel:`, relativos e `#`; externos com `rel="noopener"` e `target="_blank"`. `#` no corpo vira `h2` (a página já tem o seu `h1`).
- `metaTags({ titulo, descricao, url, imagem?, tipo, publicadoEm?, site })`: `{ title, meta, canonical }`; título até 60, descrição até 155 (sem a meta quando vazia). **Lança se o site não tem `dominio`.**
- `serializarJsonLd(obj)`: JSON com `<` escapado; usado em todo `<script type="application/ld+json">`.
- `caminhosEstaticos(sp, tipos?)`: base das rotas; `caminhosConteudo` (institucional e serviço local), `caminhosPosts` (params sem o `blog/`; lança se o post está fora de `blog/`), `caminhosCapas`, `paginasDoBlog(sp)` (12 por página, mais novos primeiro).
- `gerarSitemap(sp, extras)`, `gerarLlms(sp)`, `gerarRobots(dominio)`: nunca incluem removidos ou rascunhos.
- `svgCapa(titulo, tema)`: 1200×630, cores do tema, título em até 3 linhas. `pngCapa(titulo, tema)`: PNG via `sharp`.
- `integracaoSiteBase({ conteudo })`: ver acima.

## Desempenho (Lighthouse, celular)

`exemplo/` construído em modo `vercel` e servido estático, Lighthouse 13.3.0, Chromium headless:

| Página | Desempenho | SEO | Acessibilidade | Boas práticas |
| --- | --- | --- | --- | --- |
| `/` | 100 | 100 | 100 | 96 |
| `/blog/dica-02/` | 100 | 100 | 100 | 96 |
| `/implante-dentario-sao-paulo/` | 100 | 100 | 100 | 96 |

(Boas práticas 96: o servidor local de teste não tem `favicon.ico`, o que gera um erro de console.)

## Desenvolvimento

```
npm install
npm test            # unitários + construção do exemplo (empacota, instala do tarball e roda astro build; ~15 s)
npx tsc --noEmit
```

O `.npmrc` usa `legacy-peer-deps` só para desenvolver este pacote; não afeta quem o instala. Para rodar o `exemplo/` à mão: `cd exemplo && npm install && SITE_CONTEUDO_ARQUIVO=$PWD/conteudo.json npx astro build` (`conteudo-estatico.json` para o modo `estatico`).
