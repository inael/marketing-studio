# O que falta para o estudio publicar sozinho

Levantado em 16/12/2026 com `scripts/diag-pendencias.mjs` contra o banco de
producao, e com `git` contra o repositorio. Substitui a versao de 09/12, que
ficou desatualizada em dois pontos que importam.

## Estado medido hoje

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

`automacao_ativa = on`, `automacao_gestor = on`, credencial da Higgsfield
presente. Posts: 882 rascunhos, 23 publicados, 2 arquivados, 1 falhado.

**Cinco marcas estao prontas para publicar**, nao uma. Em 09/12 so a
`itbooster` tinha credencial; desde entao `freelancego`, `jetsend`,
`recapitule` e `usetokia` foram conectadas e ganharam horario. Faltam tres:
`assinaagora`, `darkemail` e `simpleszap`.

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

## O que falta, em ordem de risco

1. **Conectar o Instagram de `assinaagora`, `darkemail` e `simpleszap`.** Os
   horarios das tres foram criados em 19/12 (darkemail ter/qui 11h, assinaagora
   ter/qui 16h, simpleszap seg/qua/sex 16h, faixas que nao colidem com as cinco
   que ja publicam), entao a credencial e a unica coisa que falta: o diagnostico
   mostra `sem credencial IG` e nada mais.

   O atalho foi procurado e nao existe. `scripts/diag-contas-meta.mjs` mostra
   que os cinco tokens do banco sao de Pagina, nao de usuario: cada um enxerga
   so a propria Pagina, e nenhum alcanca uma conta nova. `META_OAUTH_APP_ID` e
   `META_OAUTH_APP_SECRET` estao em producao, entao o botao funciona; o que
   falta e o ato de autorizar em `midiaplay.net/marcas/<slug>/conectar`, que
   pede login do Facebook e so o dono da conta pode dar.

   **Em 20/12 a autorizacao foi dada e o diagnostico ficou definitivo.** O
   dialogo da Meta foi percorrido ao vivo com tudo marcado: 10 Paginas, 7 contas
   do Instagram, 4 portfolios. As Paginas `AssinaAgora`, `Darkemail` e
   `SimplesZap` existem, e estao no portfolio `It Booster Global` junto com as
   outras sete. O que nao existe e a conta do Instagram delas: so ha 7 contas,
   e nenhuma e dessas tres marcas. Entao nao ha nada a conectar no app ate que,
   no aplicativo do Instagram de cada uma, a conta seja profissional (Business
   ou Criador) e seja vinculada a Pagina homonima, em Configuracoes, Central de
   Contas. Feito isso, a conta aparece na lista e o botao Vincular resolve.

   **Correcao de 20/12, pelo Inael:** as contas existem. Estao logadas no
   celular dele, com estes nomes: `simpleszap`, `assinagora` e `dark.email`
   (este com ponto, diferente do slug `darkemail`). Entao nao e caso de criar
   conta, e sim de vincular: cada uma precisa ser conta profissional e apontar
   para a Pagina homonima que JA existe no portfolio It Booster Global. O risco
   do passo e criar uma Pagina nova em vez de escolher a que existe, o que
   duplicaria a marca na Meta.

   As duas contas livres hoje, `@linkbi.pro` e `@luana.bc.sc`, nao pertencem a
   nenhuma marca do estudio. Os portfolios `linkbi.pro`, `recapitule2026` e
   `DarkEmail` estao vazios: a consolidacao sob o It Booster Global ja e um
   fato, esses tres sao residuo e podem ser encerrados no Meta Business.
2. **Video sem caminho automatico.** O modelo esta conferido, mas nenhum post
   de video sai sozinho ainda: falta exercer `seedance_2_0` com credito de
   verdade uma vez, e e ai que se descobre se o plano aceita `mode: std`.
3. **O post `failed` de 14/08 da `usetokia`.** Falhou por falta de credencial,
   que a marca ja tem. Continua `failed` porque republicar em dezembro um post
   escrito em agosto e decisao de quem escreveu, nao de quem conserta o
   encanamento: o botao "Voltar para rascunho" na tela de Posts resolve.
4. **23 funcoes exportadas sem uso** e o lint pre-existente, descritos acima.

## Fora do app

A pasta `remotion/` tem dez arquivos modificados e cinco novos (`Reel03A`,
`Reel03C`, `VoiceCaptions`, `src/data/vo/`, `public/`) sem commit. Outra frente
de trabalho, intocada aqui.
