# O que falta para o estudio publicar sozinho

Levantado em 16/12/2026 com `scripts/diag-pendencias.mjs` contra o banco de
producao, e com `git` contra o repositorio. Substitui a versao de 09/12, que
ficou desatualizada em dois pontos que importam.

**Atualizado em 20/12/2026.** A trava que dava nome a este documento acabou:
as oito marcas tem credencial do Instagram aceita pela Meta. O que resta nao
impede publicacao, e a primeira pendencia da lista virou editorial, nao
tecnica.

## Estado medido em 20/12, depois das tres conexoes

| marca | credencial IG | validada na Graph | horarios | rascunhos |
|---|---|---|---|---|
| assinaagora | **sim** | 20/12 | 2 | 105 |
| darkemail | **sim** | 20/12 | 2 | 104 |
| freelancego | **sim** | 20/12 | 2 | 114 |
| itbooster | **sim** | 20/12 | 6 | 118 |
| jetsend | **sim** | 20/12 | 3 | 113 |
| recapitule | **sim** | 20/12 | 2 | 112 |
| simpleszap | **sim** | 20/12 | 3 | 104 |
| usetokia | **sim** | 20/12 | 3 | 112 |

`automacao_ativa = on`, `automacao_gestor = on`, credencial da Higgsfield
presente. Nenhuma marca com `ig_invalido`.

**As oito marcas estao prontas para publicar.** O caminho foi: 09/12 so a
`itbooster` tinha credencial; ate 16/12 entraram `freelancego`, `jetsend`,
`recapitule` e `usetokia`; em 20/12 entraram as tres ultimas,
`assinaagora`, `darkemail` e `simpleszap`.

### Estado anterior, de 16/12, para comparacao

| marca | credencial IG | horarios | rascunhos vivos | sem midia | trava |
|---|---|---|---|---|---|
| assinaagora | nao | 0 | 5 | 4 | sem credencial, sem horario |
| darkemail | nao | 0 | 5 | 4 | sem credencial, sem horario |
| freelancego | **sim** | 2 | 16 | 10 | **pronta** |
| itbooster | **sim** | 6 | 20 | 11 | **pronta** |
| jetsend | **sim** | 3 | 13 | 10 | **pronta** |
| recapitule | **sim** | 2 | 12 | 10 | **pronta** |
| simpleszap | nao | 0 | 6 | 4 | sem credencial, sem horario |
| usetokia | **sim** | 3 | 15 | 14 | **pronta** |

Posts naquele dia: 882 rascunhos, 23 publicados, 2 arquivados, 1 falhado.

## O que ja saiu da lista de 09/12

1. **Bloco 4.3, a referencia de estilo chegar ao gerador** (`ae0fb02`). Resolvido
   e ampliado: a migration `0028` quebrou o padrao visual por pilar, entao
   noticia, servico, prova e bastidor deixaram de dividir o mesmo saco de
   referencias. `src/server/padrao-visual.ts` monta, `src/server/imagem.ts`
   consome.
2. **Arte automatica com teto de creditos** (`5b016af`). `src/server/arte-orcamento.ts`
   fecha o laco: a arte sai sozinha ate o teto, e quando a Higgsfield seca o
   desvio pelo OpenRouter assume. O botao que prova o desvio antes do dia em
   que ele importa veio em `389ae33`.
3. **Horarios de quatro marcas novas**, junto com as credenciais.

## O que o Nilton entregou entre 10 e 11/12

Tudo ja no `master`, nada pendente de merge, nenhum PR aberto, e as quatro
branches dele (`design/ui-2026-11-23`, `feat/ajustes-visuais-2`,
`feat/ajustes-visuais-producao`, `feat/menu-dois-grupos`) estao mergeadas e
podem ser apagadas no GitHub.

- `7f5a734` contas e influenciadores passam a morar dentro de Marcas. Duas
  paginas de topo viraram paineis da ficha da marca (`contas-visao.tsx`,
  `influencers-panel.tsx`), e o menu lateral encolheu.
- `219bac3` passo a passo no topo da ficha da marca (`passo-a-passo-marca.tsx`).
- `bbb9d29` guarda de IA (`src/server/ia-guarda.ts`, com teste): marca sem
  producao nao gasta IA, e todo uso da Higgsfield passa a ser registrado. Entra
  em nove rotas de IA mais `dossie`, `mercado`, `influencers-ia` e `publicavel`.
- `2084278` mercado e concorrentes passam a usar o mesmo helper de login das
  outras rotas.
- `423c1cc` suprime o aviso de hidratacao do tema escuro.

## Fechado hoje, 16/12

**`ig_validado_em` e `ig_invalido` existem** (migration `0029`, commit
`00ca6ac`), o `catch` degradado de `publicavel-db.ts` saiu, e a publicacao
passou a escrever as duas colunas (`src/server/credencial-ig.ts`): post que sai
conta como conferencia, recusa da Meta marca a marca. So recusa de
autenticacao marca; imagem fora do ar continua sendo falha do post.

No caminho apareceu outra coisa. A tabela `schema_migrations` tinha 23 linhas e
o diretorio, 29 arquivos. As migrations `0024` a `0028` estavam aplicadas no
banco mas nao registradas, porque foram rodadas a mao. O `migrate.mjs` as
listava como pendentes, e rodar o lote inteiro teria reexecutado os dois
`update personas set departamentos` da `0025`, sobrescrevendo ajuste manual.
As cinco foram registradas como baseline e so a `0029` rodou de verdade. Vale
a regra: **migration nova entra pelo `migrate.mjs`, nunca pelo psql**, senao o
registro volta a divergir e o proximo lote vira roleta.

### Segunda rodada: a varredura, o fallback e a limpeza

**Varredura diaria (bloco 2.4)**, em `conferirCredenciais`, dentro da
manutencao das 3h30. Confere cada credencial contra a Graph DEPOIS de renovar
os tokens que vencem, porque conferir o token velho diria pouco. Falha de rede
nao escreve nada. A notificacao sai so na virada, nao todo dia.

Exercida ao vivo agora (`CREDENCIAL_E2E=1 npx vitest run
src/server/credencial-ig.e2e.test.ts`): **as cinco credenciais foram aceitas
pela Meta e carimbadas**, as tres marcas sem conta ficaram sem carimbo.

**Fallback que deixa rastro (bloco 2.2)**: a escolha da credencial saiu de
`publish.ts` para `credencial-ig.ts`, junto da varredura e do carimbo, porque
as tres precisam concordar sobre qual credencial e a da marca. Cair para o
ambiente agora registra o fato, nunca o token.

**Falha que avisa**: post que falha vira notificacao com link para o post. O
`failed` mais antigo esperou desde 14/08 so porque ninguem consulta o banco.

**Nenhum token em tela ou log (bloco 2.5)**: `node scripts/diag-segredos.mjs`,
que procura `console.*` com segredo ou com a marca inteira, prop de componente
client com nome de segredo, e resposta de API devolvendo a marca. Nada a
corrigir hoje. Testado com um vazamento plantado antes de merecer confianca.

**Esquema conferido**: `node scripts/diag-esquema.mjs` compara o DDL dos
arquivos com o `information_schema`. 29 de 29 registradas, 20 tabelas, 53
colunas e 25 indices presentes, constraints conferidas a mao (inclusive
`posts_status_check`, que precisa aceitar `archived`).

**`MODELO_VIDEO_PADRAO` conferido** contra o catalogo ao vivo: `seedance_2_0`
existe, aceita 4 a 15s e 9:16. Anotado que o default `mode: std` exige plano
Plus; se o primeiro video voltar com erro de plano, e so mandar `mode: fast`.

**Limpeza**: 401 linhas que nao rodavam. `higgsfield.ts` e `higgsfield-saldo.ts`
falavam com a API REST por chave, caminho substituido pela assinatura e pelo
desvio do OpenRouter; so eram importados um pelo outro e pelo proprio teste.
`app-nav.tsx` foi substituido por `side-nav` quando o menu mudou.

Sobraram 23 funcoes exportadas que ninguem importa (`createBrand`,
`deletePost`, `listDueScheduled`, `estadoDaApi` entre outras). **Nao foram
removidas de proposito**: sao operacoes de CRUD que a proxima tela pode usar, e
apagar interface interna legitima nao e limpeza, e perda. Ficam listadas aqui
como divida conhecida, para decidir com a tela na mao.

O lint tem 28 erros e 31 avisos pre-existentes, quase todos `no-explicit-any`,
boa parte na pasta `remotion/`. Nenhum nos arquivos tocados hoje. Arrumar isso
e um trabalho proprio, nao um efeito colateral.

## O posto do gestor, escolhido em 19/12

O geral passou a `gestor_modo = auto`: as onze decisoes do gestor, as dez
editoriais mais `publicar`, ficam no automatico. Nenhuma fora do padrao.

Tres coisas que a escolha tornou verdade e que importam para quem mexer
nisso depois:

- **A chave e do workspace, nao da marca.** Nao existe posto por marca; o
  que esta gravado vale para `itbooster`, `freelancego`, `jetsend`,
  `recapitule` e `usetokia` ao mesmo tempo. Pedir "liga so para uma" exige
  codigo novo, nao configuracao.
- **Gravar so o geral teria parado a publicacao.** `modoDaDecisao` le a
  chave da decisao, depois o geral, e so entao o legado. Um geral em
  `consultor` venceria o `automacao_gestor = on` e desligaria o que hoje
  alimenta o Instagram. Como o geral ficou em `auto`, a heranca nao foi
  contrariada; se um dia o geral mudar, `gestor_modo_publicar` precisa ser
  gravado a mao antes.
- **Os 92 cards represados nao vao ao ar por isso.** Nenhum deles tem
  `scheduled_at`, e `rodarJob` so publica aprovado com horario vencido.
  Eles caminham pelo fluxo, ganham arte, e param em `pronta` esperando
  agendamento. O custo e credito de arte, nao post indesejado.

Medido ao vivo: as 23:02 de 19/12 o gestor automatico tirou 82 cards de
`entrada` de uma vez. O grosso dessa fila e pauta de 05 a 10 de dezembro, ja
velha; arquiva-la antes que vire arte e uma decisao editorial que ninguem
tomou ainda.

## O clique que vinculou a conta errada, 20/12

A tela de conectar listava todas as contas que o login alcanca, sem dizer quais
ja tinham dona. Um clique exploratorio em `@usetokia` dentro da tela da
`assinaagora` gravou a conta da Tokia na marca Assina Agora: as duas ficaram com
o mesmo `ig_user_id`, e a Assina Agora passou a exibir o avatar da Tokia. Com o
gestor em automatico, que publica rascunho do dia com midia sem depender de
horario marcado, um texto da Assina Agora teria saido no feed da Tokia. Nenhum
post chegou a sair: nada dela estava aprovado nem agendado.

Desfeito no banco no mesmo dia, so na `assinaagora`. Tres consertos no codigo:
a conta com dona aparece travada com o nome da marca que a usa; a server action
recusa a vinculacao mesmo por outro caminho; e o callback parou de descartar as
Paginas sem Instagram, que eram justamente a explicacao que faltava na tela.

## As tres ultimas conexoes, fechadas em 20/12

Fechou com duas descobertas que valem mais que o resultado, porque explicam
por que o diagnostico anterior apontava para o lugar errado.

**O diagnostico de 20/12 estava errado por um motivo bobo: o link.** A URL que
eu usava para abrir a Pagina no Business Suite caia no portfolio `DarkEmail`,
um dos vazios, nao no `It Booster Global`. O id certo do It Booster Global e
`889084902178784`. Com ele a lista veio completa, e os perfis `@assinaagora`,
`@simpleszap` e `@dark.email` ja estavam la: nunca foi caso de criar conta nem
de torna-la profissional, as tres ja eram.

**O que faltava era vinculo em dois niveis, nao um.**

1. *Na Meta*, cada perfil do Instagram precisava estar conectado a sua Pagina
   homonima. Feito em Configuracoes, Paginas, selecionar a Pagina, Conectar
   ativos, Conta do Instagram, Entrar no Instagram. A Meta confirmou as tres.
   Detalhe que custa tempo: esse passo abre uma janela separada de autorizacao
   e exige que a sessao do `instagram.com` esteja na conta daquela marca, entao
   e trocar a conta ativa no Instagram antes de cada uma.
2. *No app*, a autorizacao salva do `IT Booster Master` listava **7 das 10
   contas** do Instagram, e as tres novas ficavam de fora. Reautorizar aceitando
   o default nao resolve: tem de entrar em **Editar configuracoes** e marcar
   `Selecionar tudo` na etapa das contas do Instagram. Antes: 7 selecionadas.
   Depois: 10. Dai as tres aparecem na tela de vincular com a Pagina ao lado.

**Conferido ao vivo**, nao so na tela: `CREDENCIAL_E2E=1 npx vitest run
src/server/credencial-ig.e2e.test.ts` com `DATABASE_URL` apontando para
producao. As oito credenciais foram aceitas pela Graph e carimbadas em 20/12,
nenhuma com `ig_invalido`.

A trava escrita mais cedo no mesmo dia se provou no uso real: as contas que ja
tem dona apareceram desabilitadas, com o nome da marca que as usa, e nao houve
como repetir o engano do `@usetokia`.

Sobrou de residuo: `@linkbi.pro` e `@luana.bc.sc` nao pertencem a nenhuma marca
do estudio, e os portfolios `linkbi.pro`, `recapitule2026` e `DarkEmail` seguem
vazios. A consolidacao sob o It Booster Global e um fato; esses tres podem ser
encerrados no Meta Business.

## O que falta, em ordem de risco

1. **A pauta represada precisa de decisao editorial.** As oito marcas publicam,
   entao a trava deixou de ser tecnica. O gestor automatico tirou 82 cards de
   `entrada` de uma vez em 19/12 e o grosso e pauta de 05 a 10 de dezembro. Eles
   caminham, ganham arte e param em `pronta` esperando agendamento: o custo e
   credito de arte gasto em texto velho. Arquivar o que e anterior a 15/12 e a
   decisao que ninguem tomou ainda.
2. **Video sem caminho automatico.** O modelo esta conferido, mas nenhum post
   de video sai sozinho ainda: falta exercer `seedance_2_0` com credito de
   verdade uma vez, e e ai que se descobre se o plano aceita `mode: std`.
3. **O post `failed` de 14/08 da `usetokia`.** Falhou por falta de credencial,
   que a marca ja tem. Continua `failed` porque republicar em dezembro um post
   escrito em agosto e decisao de quem escreveu, nao de quem conserta o
   encanamento: o botao "Voltar para rascunho" na tela de Posts resolve.
4. **LinkedIn parado em pre-requisito externo.** O botao esta barrado de
   proposito em `src/app/api/connections/linkedin/start/route.ts` ate
   `LINKEDIN_COMMUNITY_API_APROVADA=on`. Para liberar: enviar o formulario de
   acesso da Community Management API (pede razao social e endereco
   registrados da empresa, dado que so o Inael tem), trocar o client id e o
   secret pelos do app dedicado `786ldmc2pl6uin`, e so entao ligar a chave.
5. **23 funcoes exportadas sem uso** e o lint pre-existente, descritos acima.

## Fora do app

A pasta `remotion/` tem dez arquivos modificados e cinco novos (`Reel03A`,
`Reel03C`, `VoiceCaptions`, `src/data/vo/`, `public/`) sem commit. Outra frente
de trabalho, intocada aqui.
