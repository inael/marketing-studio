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

## O que falta, em ordem de risco

1. **Token do Instagram, o que sobrou dos blocos 2.2 / 2.4 / 2.5.** A marcacao
   da credencial recusada saiu hoje, pelo caminho da publicacao. Falta o
   fallback logado na credencial do banco, a varredura diaria (a marca que
   passa semanas sem publicar tem o token vencendo em silencio, porque so quem
   publica carimba), e a varredura que garante que nenhum token aparece em
   tela ou log. Agora pesa mais: cinco marcas publicam, nao uma.
2. **Conectar o Instagram de `assinaagora`, `darkemail` e `simpleszap`** e dar
   horario as tres. Trabalho de configuracao, depende de criar os logins.
3. **O post que falhou.** Um `failed` no banco, sem ninguem olhando. Nao ha
   tela nem alerta para publicacao que falha.
4. **`MODELO_VIDEO_PADRAO`**: `seedance_2_0` nunca foi conferido contra o
   catalogo ao vivo da Higgsfield. Video continua sem caminho automatico.
5. **Posto do gestor na Config.** O geral esta `on`, e so a decisao `publicar`
   ficou em `auto` por heranca do `automacao_gestor` antigo. Cada decisao
   precisa de um posto escolhido a mao.

## Fora do app

A pasta `remotion/` tem dez arquivos modificados e cinco novos (`Reel03A`,
`Reel03C`, `VoiceCaptions`, `src/data/vo/`, `public/`) sem commit. Outra frente
de trabalho, intocada aqui.
