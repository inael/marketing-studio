# O que falta para o estudio publicar sozinho

Levantado em 09/12/2026 com `scripts/diag-pendencias.mjs` contra o banco de
producao. Nao e opiniao: cada linha abaixo saiu de uma consulta.

## Estado medido

| marca | credencial IG | horarios | rascunhos | sem midia |
|---|---|---|---|---|
| assinaagora | nao | 0 | 106 | 105 |
| darkemail | nao | 0 | 104 | 103 |
| freelancego | nao | 0 | 104 | 102 |
| itbooster | **sim** | 0 | 104 | 102 |
| jetsend | nao | 0 | 105 | 103 |
| recapitule | nao | 0 | 104 | 104 |
| simpleszap | nao | 0 | 104 | 102 |
| usetokia | nao | 0 | 103 | 102 |

- `brand_timeslots` esta **vazia no sistema inteiro**: zero horarios.
- 834 posts no banco: 834 rascunhos, 1 publicado, 1 falhado. 823 sem midia.
- `automacao_ativa = on`. A chave `automacao_gestor` **nao existe**, logo o
  gestor automatico esta desligado e nao publicaria nem com midia pronta.
- A credencial da Higgsfield esta no banco (`higgsfield_oauth`), e a renovacao
  server-to-server esta provada.

## O bloqueio real

Nenhuma marca tem horario. Pela trava do bloco 1 (`marcaPublicavel`), marca sem
horario nao gera e nao publica. Entao hoje o estudio esta parado de proposito,
e nao por defeito: a trava esta fazendo o trabalho dela.

A trava tambem se confirma pelos numeros: 16 rascunhos criados em 07/12, 17 em
08/12 (dia em que a trava entrou), e **nenhum em 09/12**.

## Caminho minimo para um post publicado hoje

1. Dar horario a `itbooster`, a unica com credencial. E clique na tela da
   marca; a UI existe (`marcas/[slug]`, acoes em `marcas/actions.ts`).
2. Gerar a arte de um rascunho do dia: 2 creditos, ~5 segundos.
3. Aprovar. O cron `/api/cron/publish` roda a cada 15 minutos e publica.

## Pendencias de codigo, em ordem de valor

1. **Bloco 4.3** - a referencia de estilo existe no banco e nunca chega ao
   gerador de imagem. A spec ja marcava como "o ponto que falta hoje".
2. **Arte automatica com teto** - fechar o laco no `planMorning`, com limite
   diario de creditos. Sem teto, 8 marcas x rascunhos/dia queimam o plano.
3. **Bloco 6.1** - arquivar os 823 rascunhos sem midia. Sem isso, qualquer
   automacao de arte tem um campo minado de lixo de setembro na frente.
4. **Bloco 2.2 / 2.4 / 2.5** - credencial do banco com fallback logado, marcar
   marca como pendente quando a renovacao falhar, e varredura de token em tela.
5. **Colunas ausentes** - `publicavel-db.ts` pede `ig_invalido` e
   `ig_validado_em`, que nao existem no banco; o `catch` do arquivo cai no
   caminho degradado toda vez. Funciona, mas por acidente.

## O que o Nilton entregou em 08/12

- `bb6990d` botao "Voltar para rascunho", desfaz aprovacao.
- `536fdc9` rota `/api/media/servidor`: imagem ate 4MB sobe pelo servidor, sem
  CORS; dashboard conta Instagram pela conta da propria marca.
- `b5db179` remove o hover amarelo e o componente `cor-botoes`.
- `dcc3c52` logo novo e painel de primeiros passos organizado.

Nada dele esta pendente de merge: `master` local e `origin/master` sao iguais.
