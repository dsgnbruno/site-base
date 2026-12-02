# @brunofaria/site-base

Base compartilhada dos sites de clientes (Astro). Esta versão (0.1.0) traz a camada de dados: leitura do conteúdo publicado no banco, Markdown seguro, SEO (meta tags e JSON-LD) e rotas estáticas. O código não contém segredos.

## Instalação

No `package.json` do site (projeto Astro 5):

```json
"dependencies": {
  "@brunofaria/site-base": "github:dsgnbruno/site-base#v0.1.0"
}
```

O repositório é público, então a Vercel instala sem token. Os arquivos `.ts` são consumidos direto pelo Astro/Vite (não há etapa de build do pacote). Requer Node 20.19 ou superior.

## Variáveis de ambiente

| Variável | Para quê |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_KEY` | chave publicável (pública) |
| `SITE_BUILD_TOKEN` | token do próprio site (no banco só existe o hash SHA-256) |
| `SITE_CONTEUDO_ARQUIVO` | opcional: caminho de um JSON com o conteúdo; quando definido, nada é lido do banco (testes e construção offline) |

Se a leitura falhar, a função lança `Error('Não foi possível ler o conteúdo do site: <motivo>')` e a construção deve falhar: a Vercel mantém o deploy anterior. Nunca se publica um site com conteúdo vazio por erro.

## API

```ts
import { carregarSite, carregarSiteDoAmbiente } from '@brunofaria/site-base/carregar';
import { renderizarMarkdown } from '@brunofaria/site-base/markdown';
import { metaTags, jsonLdNegocio, jsonLdArtigo, jsonLdFaq, jsonLdBreadcrumb } from '@brunofaria/site-base/seo';
import { caminhosEstaticos, relacionados } from '@brunofaria/site-base/rotas';
import type { Site, Conteudo, SitePublicado } from '@brunofaria/site-base/tipos';
```

- `carregarSite({ supabaseUrl, chavePublica, token, fetch? }): Promise<SitePublicado>`: chama `POST {supabaseUrl}/rest/v1/rpc/site_publicado` com `{ "p_token": token }` (tempo limite de 10 s). Lança em erro de rede, HTTP, JSON inválido ou `site` ausente.
- `carregarSiteDoAmbiente(env = process.env): Promise<SitePublicado>`: usa `SITE_CONTEUDO_ARQUIVO` ou `SUPABASE_URL` + `SUPABASE_KEY` + `SITE_BUILD_TOKEN`; se faltar algo, lança listando o que falta.
- `renderizarMarkdown(md): string`: `markdown-it` com `html: false`, `linkify` e `typographer`. Só links http(s), `mailto:`, `tel:`, relativos e `#` viram `<a>`; os demais (como `javascript:`) ficam como texto. Links externos recebem `rel="noopener"` e `target="_blank"`.
- `metaTags({ titulo, descricao, url, imagem?, tipo, publicadoEm?, site })`: devolve `{ title, meta, canonical }`. Título com no máximo 60 caracteres (`| {site.nome}` quando couber); descrição cortada em 155 no fim de palavra; `canonical` sem barra final e com o domínio do site.
- `jsonLdNegocio(site)`, `jsonLdArtigo(conteudo, site)`, `jsonLdFaq(faq)` (devolve `null` se vazio), `jsonLdBreadcrumb(itens)`: objetos schema.org.
- `caminhosEstaticos(sp)`: `{ params: { slug }, props: { conteudo } }[]` para a rota `[...slug]`, sem as páginas `personalizada`.
- `relacionados(sp, conteudo, n = 3)`: no máximo `n`, nunca o próprio conteúdo. Post: o `relacionado_id` primeiro; serviço: posts que apontam para ele; depois por palavra-chave/serviço.

## Desenvolvimento

```
npm install
npm test
npx tsc --noEmit
```

(o `.npmrc` usa `legacy-peer-deps` só para desenvolver este pacote; não afeta quem o instala.)
