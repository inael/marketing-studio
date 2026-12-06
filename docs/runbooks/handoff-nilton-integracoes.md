# Handoff Nilton — conectar sites e redes sociais

Data: 2026-12-02 · Repo: https://github.com/inael/marketing-studio · Produção: https://midiaplay.net

Este documento responde ponto a ponto a lista de "dados necessários" que você mandou,
com três correções importantes e o inventário real do que já está configurado.

---

## Resumo em uma frase

**Nenhuma variável de ambiente está faltando em produção.** As 20 variáveis que o
código lê já estão cadastradas no Vercel (confirmado em 02/12/2026 com
`vercel env ls production`). O que bloqueia a publicação hoje não é `.env`: é
(a) permissão aprovada na Meta e (b) token por marca gravado no banco.

---

## 1. Três correções na sua lista

### 1.1 `META_APP_ID` e `META_APP_SECRET` não existem no código

Você listou esses dois nomes para "troca de token de longa duração". Fiz
`grep -rn "META_APP_ID\|META_APP_SECRET"` em `src/` e **não há nenhuma ocorrência**.
O código só lê:

- `META_OAUTH_APP_ID` e `META_OAUTH_APP_SECRET` — usados tanto no `start` quanto no
  `callback` do OAuth (`src/app/api/connections/instagram/start/route.ts:20` e
  `callback/route.ts:27-28`). A troca pelo token de longa duração acontece no mesmo
  callback, com o mesmo par.

Se você cadastrar `META_APP_ID`/`META_APP_SECRET`, elas ficam inertes. É um par só,
não dois.

### 1.2 `HOSTINGER_API_TOKEN` não é variável de ambiente do app

`tools/hostinger_dns.py:19` lê esse token **parseando o arquivo** `services.env` linha
a linha, não via `process.env`. É script de operação local (DNS), não entra no runtime
do Next e não precisa ir para o Vercel.

### 1.3 O `.env.example` está incompleto

Ele tem 13 linhas e lista só banco, Logto, R2 e a conta piloto. Faltam
`META_OAUTH_*`, `LINKEDIN_OAUTH_*`, `TWITTER_SCRAPER_*` e `CRON_SECRET` — foi por isso
que a sua lista divergiu. Vale um PR corrigindo o `.env.example` com a lista da seção 2.

---

## 2. Inventário real — o que já está em produção

Resultado de `vercel env ls production` no projeto `marketing-studio`
(team `inaels-projects-f2dcb9b7`), em 02/12/2026. Todas presentes e criptografadas:

| Variável | Cadastrada há | Onde o valor vive |
|---|---|---|
| `DATABASE_URL` | 119d | vault: `MARKETING_STUDIO_DATABASE_URL` |
| `LOGTO_ENDPOINT` | 119d | ver observação em 2.1 |
| `LOGTO_APP_ID` | 119d | vault: `LOGTO_MARKETING_STUDIO_APP_ID` |
| `LOGTO_APP_SECRET` | 119d | vault: `LOGTO_MARKETING_STUDIO_APP_SECRET` |
| `LOGTO_COOKIE_SECRET` | 119d | vault: `LOGTO_MARKETING_STUDIO_COOKIE_SECRET` |
| `LOGTO_BASE_URL` | 119d | `https://midiaplay.net` |
| `R2_ENDPOINT` | 119d | vault: `R2_ENDPOINT` |
| `R2_ACCESS_KEY_ID` | 119d | vault: `R2_ACCESS_KEY_ID` |
| `R2_SECRET_ACCESS_KEY` | 119d | vault: `R2_SECRET_ACCESS_KEY` |
| `R2_BUCKET` | 119d | só no Vercel (ver 2.2) |
| `R2_PUBLIC_BASE` | 119d | só no Vercel (ver 2.2) |
| `META_ITBOOSTER_IG_USER_ID` | 119d | vault: `META_ITBOOSTER_IG_USER_ID` (= `17841458874804890`) |
| `META_ITBOOSTER_ACCESS_TOKEN` | 119d | vault: `META_ITBOOSTER_ACCESS_TOKEN` |
| `CRON_SECRET` | 114d | vault: `MARKETING_STUDIO_CRON_SECRET` |
| `META_OAUTH_APP_ID` | 111d | vault: `META_APP_ID_LIVE` (= `839701598761781`) |
| `META_OAUTH_APP_SECRET` | 111d | vault: `META_APP_SECRET_LIVE` |
| `LINKEDIN_OAUTH_CLIENT_ID` | 110d | vault: `LINKEDIN_ITBOOSTER_CLIENT_ID` |
| `LINKEDIN_OAUTH_CLIENT_SECRET` | 110d | vault: `LINKEDIN_ITBOOSTER_CLIENT_SECRET` |
| `TWITTER_SCRAPER_URL` | 98d | vault: `https://twitter-scraper.itbooster.com.br` |
| `TWITTER_SCRAPER_TOKEN` | 98d | vault: `TWITTER_SCRAPER_TOKEN` |

### 2.1 Divergência a conferir: o endpoint do Logto

O `.env.example` diz `https://auth.midiaplay.net`, mas o vault central registra a
instância em `https://auth.itbooster.com.br`. Não sei qual dos dois está de fato no
Vercel (o valor é criptografado e não foi lido). **Confira antes de mexer em login** —
se forem duas instâncias diferentes, o `LOGTO_APP_ID` de uma não vale na outra.

### 2.2 Duas variáveis sem registro no vault

`R2_BUCKET` e `R2_PUBLIC_BASE` existem no Vercel mas **não estão no `services.env`**
(lá só há `R2_LUANA_BUCKET` / `R2_LUANA_PUBLIC_BASE`, de outro projeto). Ao recuperá-las,
grave no vault para não dependerem só do Vercel.

---

## 3. Como receber os valores (não peça por chat nem e-mail)

Ordem de preferência:

1. **`vercel env pull .env.local`** no repo, com acesso ao team "IT Booster" no Vercel.
   É a forma canônica: pega os valores reais de produção sem ninguém transcrever nada.
2. **Vault central** `~/.claude/credentials/services.env` na máquina do Inael. A coluna
   "Onde o valor vive" da tabela acima dá o nome exato da chave. Pedir ao Inael para
   exportar só as linhas necessárias.
3. **Infisical** (`INFISICAL_URL`, já no vault) se preferirem um cofre com ACL por pessoa.

Não há `.env` comitado e nenhum desses valores deve ir para o git.

---

## 4. Instagram / Meta — o bloqueio real

Env está completa. O que falta é do lado da Meta.

**App correto:** `839701598761781` ("IT Booster Master", LIVE). Existem dois homônimos:
`27036330539386045` é o de desenvolvimento e `1892348125055948` é o "IT Booster
Mensageria". **Nenhum dos dois serve** — token gerado neles não publica.

**Business Manager:** `889084902178784`. Conta piloto: `@IT Booster | Sistemas com IA`,
IG Business ID `17841458874804890`.

**Redirect URI a cadastrar no app Meta** (Facebook Login → Valid OAuth Redirect URIs):

```
https://midiaplay.net/api/connections/instagram/callback
```

**Escopos que o código pede** (`instagram/start/route.ts:8-13`):
`instagram_basic`, `instagram_content_publish`, `pages_show_list`,
`pages_read_engagement`, `business_management`.

**Estado hoje:** no app LIVE, só `email` e `public_profile` têm Advanced Access. As
cinco permissões de Instagram **nunca passaram por App Review**. Sob Standard Access
elas tendem a funcionar para contas que pertencem à própria Business Manager (o nosso
caso), mas não para cliente externo. Para publicar em conta de cliente, App Review é
obrigatório. Isso não está feito e é o item de maior lead time da lista toda.

**Caminho alternativo sem OAuth:** System User token na Business Manager (não expira),
colado direto no formulário da marca. O passo a passo está em
[prompt-navegador-conectar-instagram.md](prompt-navegador-conectar-instagram.md).

---

## 5. LinkedIn

**Redirect URI a cadastrar:**

```
https://midiaplay.net/api/connections/linkedin/callback
```

Atenção: o vault registra `LINKEDIN_ITBOOSTER_REDIRECT_URI=https://n8n.toolpad.cloud/rest/oauth2-credential/callback`.
O app LinkedIn está configurado para o n8n, **não** para o midiaplay. Precisa **adicionar**
o callback acima (não substituir, para não quebrar o n8n).

**Escopos** (`linkedin/start/route.ts:9`): `openid profile w_organization_social rw_organization_admin`.
Os dois últimos exigem o produto **Community Management API** aprovado no app, e isso
depende de a Página do LinkedIn ter verificado o app. Mesma natureza de bloqueio do
App Review da Meta: não é código, é aprovação.

---

## 6. Twitter / X

`TWITTER_SCRAPER_URL` e `TWITTER_SCRAPER_TOKEN` já estão no Vercel apontando para
`https://twitter-scraper.itbooster.com.br`. **Confirme se o microserviço está de fato
no ar na VPS** — `src/app/api/twitter/connect/route.ts:20` devolve
"Microserviço do Twitter ainda não configurado" quando a env falta, mas não distingue
"env faltando" de "serviço fora do ar". É consumido por `src/server/signals.ts` em três
pontos (39, 63, 82).

Se subir URL nova, cadastre em https://status.toolpad.cloud/ (regra da casa: URL pública
fora do dashboard fica invisível quando cai).

---

## 7. Cron

`vercel.json` já declara três crons: `/api/cron/publish` a cada 15 min,
`/api/cron/plan` às 11h UTC e `/api/cron/autopilot` às 12h UTC. A Vercel envia
`Authorization: Bearer <CRON_SECRET>` e as três rotas validam contra `process.env.CRON_SECRET`.
Já está configurado — não gere segredo novo sem atualizar a env, ou os três crons
passam a falhar silenciosamente.

---

## 8. Dados por marca (tabela `brands`)

Colunas relevantes (`src/server/brands.ts:11-17`): `ig_user_id`, `ig_token`,
`linkedin_org_id`, `linkedin_token`, `site_url`.

**Pegadinha de precedência — os dois caminhos divergem:**

- `src/server/publish.ts:27` (`resolveAccount`): tenta **primeiro** `brand.ig_user_id` +
  `brand.ig_token`; só cai para `META_<SLUG>_*` se o banco estiver vazio.
- `src/server/planner.ts:47` (`resolveIg`): tenta **primeiro** `META_<SLUG>_*`, depois
  `META_ITBOOSTER_*` como fallback global. Não olha o banco.

Ou seja: a mesma marca pode planejar com a conta da env e publicar com a conta do banco.
Alinhar isso é um bug a corrigir, não uma configuração a preencher.

A UI mostra "Conta já resolvida por variável de ambiente" quando
`META_<SLUG>_IG_USER_ID` existe (`src/app/(app)/marcas/[slug]/page.tsx:30`).

**Não existe `META_<SLUG>_*` cadastrada para marca nenhuma hoje** — só a piloto
`META_ITBOOSTER_*`. Então, hoje, todas as marcas publicariam pela conta piloto se o
caminho do planner fosse usado.

---

## 9. Sobre "conector de site"

Sua observação está certa: **não existe conector de site**. `site_url` é só um campo de
texto da marca, usado como contexto para a IA e para relatórios. Não há crawler, nem
pixel, nem integração de CMS. Se "conectar sites" era requisito, é feature nova, não
configuração.

---

## 10. Ordem sugerida de trabalho

1. `vercel env pull` e confirmar o valor real de `LOGTO_ENDPOINT` (seção 2.1).
2. Gravar `R2_BUCKET` e `R2_PUBLIC_BASE` no vault (seção 2.2).
3. Corrigir o `.env.example` com as 20 variáveis reais.
4. Cadastrar os dois redirect URIs (seções 4 e 5) — rápido e desbloqueia o botão "Conectar".
5. Abrir App Review na Meta e pedir Community Management API no LinkedIn — **maior lead
   time, comece já**, roda em paralelo com o resto.
6. Alinhar a precedência de credencial entre `publish.ts` e `planner.ts` (seção 8).
7. Verificar se o microserviço do Twitter responde (seção 6).

Enquanto 4 e 5 não voltam, o caminho que publica hoje é o System User token da seção 4,
na conta piloto.

---

# Apêndice — estado verificado das chaves (06/12/2026)

Testei cada credencial **contra a API de verdade**, não só conferi se existe.
Banco consultado: `supabase.toolpad.cloud:5432/marketing_studio` (sem SSL —
`ssl: "require"` é recusado pelo servidor; use `ssl: false`).

| Serviço | Estado | Evidência |
|---|---|---|
| **Instagram (marca `itbooster`)** | Funciona | Graph v21.0 → 200, `@itboosterglobal`, 423 seguidores. Container de mídia criado e `status_code: FINISHED` |
| Instagram (outras 7 marcas) | Sem credencial | `ig_user_id`/`ig_token` nulos no banco e sem `META_<SLUG>_*` no Vercel |
| **ElevenLabs** | Funciona | `/v1/user/subscription` → 200, tier `creator`, 2.274/363.000 caracteres usados |
| **Logto** | Funciona | `auth.midiaplay.net` e `auth.itbooster.com.br` → ambos 200 no OIDC discovery |
| R2 | Serve as artes | HEAD numa arte publicada → 200 `image/png`, 1,4 MB |
| Twitter scraper | No ar | HTTP 404 na raiz (serviço responde, a rota `/` não existe) |
| **Higgsfield** | **Sem saldo** | Credencial aceita (`/estimate` → 200), mas geração → `403 not_enough_credits` |
| **LLM principal (usetokia)** | **401** | "Esta API key não pertence a nenhuma conta Tokia" |
| **LLM reserva (litellm)** | **401** | "Key is blocked. Update via /key/unblock if you're admin" |
| LinkedIn | Não conectado | Nenhuma marca com `linkedin_token`; app aponta o callback para o n8n |

## Os dois provedores de texto estão fora ao mesmo tempo

`getAiConfig` usa `usetokia` como principal e `litellm` como reserva
(`src/server/settings.ts:28-50`). As duas chaves estão em `app_settings`, **não**
em variável de ambiente, e as duas devolvem 401. Consequência: gerar legenda ou
sugestão nova falha hoje, sem fallback.

A chave do LiteLLM no banco **não é** a `LITELLM_MASTER_KEY` do vault — é outra,
e está bloqueada no proxy. Duas saídas: desbloquear (`/key/unblock`, precisa ser
admin do LiteLLM) ou trocar por uma key válida na tela Config.

## O token que publica veio do app de desenvolvimento

`debug_token` no `META_ITBOOSTER_ACCESS_TOKEN`: tipo `PAGE`, `app_id`
**`27036330539386045`**, expiração **NUNCA**, e carrega `instagram_content_publish`
entre ~50 escopos. Ou seja: o app que eu havia marcado como "não use" no runbook é
justamente o que funciona. O runbook foi corrigido.

Isso também responde a dúvida do App Review: para a conta própria da Business
Manager, as permissões de Instagram **já estão valendo**. O App Review continua
necessário para publicar em conta de cliente, não para o piloto.

## Limpeza executada

789 rascunhos sem arte, criados antes de outubro/2026, receberam `deleted_at`
(soft-delete, o mesmo que o botão de excluir do app faz — reversível com
`update posts set deleted_at=null`). De 801 rascunhos para 12.

Nenhum post com arte foi tocado. Restam 11 rascunhos com arte e 1 sem.

## Modelo de imagem trocado

`app_settings.higgsfield_model` estava `higgsfield-ai/soul/standard`
(3,000 créditos / US$ 0,188 por imagem). Passou para
`higgsfield-ai/soul/v2/standard` (0,090 créditos / US$ 0,006): **33x mais barato**,
mesmo payload. Custos conferidos no `/estimate`, que é gratuito.

O valor estava gravado no banco, então sobrepunha o `DEFAULT_IMAGE_MODEL` do
código. Vale saber ao mexer em `src/lib/models.ts`: o banco vence.

---

# Apêndice 2 — publicação feita e LLM consertado (06/12/2026)

## Publicação real, pelo caminho de produção

**No ar:** https://www.instagram.com/p/DgnME__jLUA/ (`@itboosterglobal`, 06/12/2026
15:35 UTC). Primeira publicação da conta desde 29/04/2026.

Não publiquei por fora: agendei o post (`status='scheduled'`, `scheduled_at` no
passado) e chamei **`GET /api/cron/publish` em produção** com o `CRON_SECRET`.
Resposta: `{"processados":1,"resultados":[{"resultado":"publicado"}]}`. Ou seja, o
código deployado funciona de ponta a ponta — `rodarJob` → `publishPost` →
Graph API → `external_url` gravado.

Isso valida de uma vez: trava por post, `setPostStatus`, gravação do permalink e o
cron da Vercel (que roda a cada 15 min com esse mesmo segredo).

### Como repetir pela interface

Posts → etapa "Pronto pra aprovar" → abrir → Aprovar → Publicar agora. Só funciona
na marca `itbooster`; as outras sete não têm credencial.

### Cuidado ao testar o cron

`pegarLote` (`src/server/publicacao-job.ts:22`) recolhe status `scheduled`
**e** `approved`, qualquer um com `scheduled_at` vencido. Antes do teste tirei o
`scheduled_at` de um post `approved` sem arte (marca `usetokia`) para ele não
entrar no lote junto. Quem for testar o cron à mão deve conferir o lote primeiro.

## LiteLLM desbloqueado

A key estava `blocked: true` no proxy. As rotas de administração (`/key/*`) **não
são expostas** em `litellm.toolpad.cloud` — o reverse proxy só publica `/v1/*` e
`/health/*`, então `/key/unblock` devolve 404 de fora.

Caminho que funcionou: túnel SSH para o endereço onde o container escuta, que é o
**IP Tailscale**, não localhost:

```bash
ssh -i ~/.ssh/hostinger_id_ed25519 -f -N -L 4556:100.121.57.21:4000 root@72.61.135.214
# depois, POST http://127.0.0.1:4556/key/unblock  com a LITELLM_MASTER_KEY
```

Resultado: key desbloqueada, teste pelo proxy público → 200. `ai_provider` passou de
`usetokia` para `litellm` em `app_settings`, porque a chave da Tokia continua 401.

### A key do Marketing Studio é emprestada de outro projeto

`/key/info` mostra `key_alias: "recapitule-all"`. O Marketing Studio está usando a
chave do **Recapitule**: gasto US$ 0,275 de um teto de US$ 50, compartilhado. Duas
consequências: o custo do Studio entra na conta do Recapitule, e se aquele teto
estourar os dois param juntos — foi provavelmente o que bloqueou a key agora.

Vale gerar uma key própria (`POST /key/generate` pelo mesmo túnel, com alias
`marketing-studio` e teto próprio) e trocar em Config. Não fiz porque mexe em
atribuição de custo entre projetos.

## O que continua pendente

- **Higgsfield sem saldo**: top-up em `cloud.higgsfield.ai` (não em `higgsfield.ai`;
  são carteiras separadas). Até lá, gerar arte nova pelo app falha com
  `not_enough_credits`. Publicar não depende disso — restam 10 rascunhos com arte.
- **Chave da Tokia (`usetokia`) em 401**: hoje é a reserva, então o app ficou sem
  fallback de texto. Criar key nova no dashboard da Tokia.
- **LinkedIn**: nenhuma marca com token, e o callback do app aponta para o n8n.
- **7 marcas sem Instagram**: só `itbooster` publica.

## Key própria do LiteLLM (06/12/2026)

O Studio deixou de usar a chave emprestada do Recapitule. Criada pelo mesmo túnel
SSH, com `POST /key/generate`:

- alias `marketing-studio`, teto **US$ 25 / 30 dias** (ajustável com `/key/update`)
- gravada em `app_settings.litellm_api_key` e no vault como
  `MARKETING_STUDIO_LITELLM_KEY`
- a chave `recapitule-all` **não** foi revogada: segue intacta para aquele projeto

O proxy oferece 650 modelos; o `gpt-4o-mini` configurado existe na lista.

### Geração de texto validada de ponta a ponta

Reproduzi a chamada exata de `chatJson` (`src/server/planner.ts:76`) com a config
que está no banco: 2.237 ms, 114+148 tokens, `extractJson` parseou, e os seis
campos do contrato (`titulo`, `angulo`, `legenda`, `formato`, `imagem_prompt`,
`hashtags`) voltaram preenchidos. Gerar sugestão e legenda volta a funcionar.

Detalhe de qualidade, não bloqueante: o modelo devolveu `hashtags:
["#Automação","@itbooster"]` — enfiou uma menção no array de hashtags. Se isso se
repetir, vale apertar o prompt ou filtrar o que não começa com `#` antes de gravar.

---

## Apendice E - LinkedIn: redirect_uri nao registrado (06/12/2026)

Clicar em "Conectar" no LinkedIn leva a pagina de erro do proprio LinkedIn:

> The redirect_uri does not match the registered value

Nao e bug do codigo. A rota `/api/connections/linkedin/start` monta o
`redirect_uri` a partir de `LOGTO_BASE_URL`, que em producao vale
`https://midiaplay.net`. O valor enviado e, portanto:

```
https://midiaplay.net/api/connections/linkedin/callback
```

Esse endereco **nao esta** na lista de URLs autorizadas do app LinkedIn
(client id `77e90q6100fyyr`), que hoje aponta para o n8n.

**O que fazer** (LinkedIn Developers > o app > aba Auth > "Authorized
redirect URLs for your app"): **ADICIONAR** a URL acima, sem remover a do
n8n - as duas convivem, o LinkedIn aceita varias. Depois de salvar, o botao
funciona sem mudanca nenhuma no codigo.

Continua valendo o que o Apendice A ja dizia: **publicar** pela Pagina
depende da Community Management API aprovada. Autorizar e publicar sao duas
barreiras diferentes; esta aqui e so a primeira.

---

## Apendice F - Instagram: dominio nao registrado no app Meta (06/12/2026)

Clicar em "Conectar" no Instagram cai numa pagina do Facebook dizendo:

> Nao e possivel carregar o URL. O dominio dessa URL nao esta incluido nos
> dominios do app.

Mesmo caso do LinkedIn (Apendice E): configuracao no portal, nao codigo. A
rota `/api/connections/instagram/start` manda para o dialogo do Facebook com

```
redirect_uri = https://midiaplay.net/api/connections/instagram/callback
```

e o app usado e o do `META_OAUTH_APP_ID`.

### Atencao: existem DOIS apps chamados "IT Booster Master"

| App ID | Onde aparece | Situacao |
|---|---|---|
| `839701598761781` | `META_OAUTH_APP_ID` (o botao Conectar usa este) | dominio midiaplay.net NAO registrado |
| `27036330539386045` | emitiu o `META_ITBOOSTER_ACCESS_TOKEN` que publica hoje | tem `instagram_content_publish` funcionando, token sem validade |

Confirmado em 06/12/2026 via `GET /app` e `debug_token`.

**Recomendacao:** fazer o OAuth pelo app **`27036330539386045`**, o que
comprovadamente publica. Conectar pelo `839701598761781` pode dar certo no
login e falhar depois na publicacao, se esse app nao tiver Advanced Access em
`instagram_content_publish` - e ai o erro aparece so na hora de postar, que e
o pior momento pra descobrir.

**Passos** (developers.facebook.com > o app > Configuracoes > Basico):
1. Em **Dominios do app**, adicionar `midiaplay.net`.
2. Em **Login do Facebook > Configuracoes > URIs de redirecionamento do OAuth
   validos**, adicionar
   `https://midiaplay.net/api/connections/instagram/callback`.
3. Se for o app `27036330539386045`, trocar no Vercel (Production)
   `META_OAUTH_APP_ID` e `META_OAUTH_APP_SECRET` para os dele e redeployar.
4. Conferir que `instagram_basic`, `instagram_content_publish`,
   `pages_show_list`, `pages_read_engagement` e `business_management` estao com
   Advanced Access (as cinco que a rota pede em SCOPES).
