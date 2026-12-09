# O que falta para o estudio publicar sozinho

Levantado em 09/12/2026 com `scripts/diag-pendencias.mjs` contra o banco de
producao. Nao e opiniao: cada linha saiu de uma consulta.

## Estado medido, depois do trabalho de hoje

| marca | credencial IG | horarios | rascunhos vivos | sem midia |
|---|---|---|---|---|
| assinaagora | nao | 0 | 5 | 4 |
| darkemail | nao | 0 | 5 | 4 |
| freelancego | nao | 0 | 6 | 4 |
| itbooster | **sim** | **6** | 6 | 4 |
| jetsend | nao | 0 | 5 | 4 |
| recapitule | nao | 0 | 4 | 4 |
| simpleszap | nao | 0 | 6 | 4 |
| usetokia | nao | 0 | 5 | 4 |

A `itbooster` esta **pronta para publicar**. As outras sete seguem travadas por
falta de credencial do Instagram, que e trabalho de conectar conta, nao de
codigo.

## Correcao de um numero que eu dei errado

A primeira versao desta pagina dizia 823 rascunhos sem midia. Era a contagem
sem filtrar `deleted_at`: 790 daqueles rascunhos ja estavam excluidos (exclusao
reversivel), e apareciam so porque a linha continua no banco para a
contabilidade de "excluidos". Rascunho VIVO eram 42, nao 823, numero coerente
com os 43 que a spec do bloco 1 registrou em 08/12.

Consequencia pratica: a decisao de arquivar foi tomada com o numero errado, e o
arquivamento pegou 2 posts em vez de centenas. Nada se perdeu, porque arquivar
nao apaga. O script ja filtra `deleted_at`.

## O que foi feito hoje

1. **Tres telas voltaram a funcionar.** `brand_pilares`, `influencer_fotos` e
   `post_jobs` tinham dono `postgres` em vez de `ms_app`, e o app recebia
   `permission denied` nos pilares da marca, nas fotos do influencer e na fila
   de agentes do workflow. Os commits de pilares (`fe79f7e`) e de ficha de
   angulos (`bcdd4e9`) nunca rodaram de verdade no ar.
2. **O migrate deixou de mentir.** A versao antiga tinha a lista de arquivos
   escrita a mao e aplicava so a `0001`; as migrations 0002 a 0021 nunca
   passaram por ela. Agora le o diretorio, aplica em ordem o que falta e
   registra em `schema_migrations`. As 22 estao registradas.
3. **Arquivamento de rascunho** (bloco 6.1 e 6.2), com `archived` na maquina de
   estados: arquivado volta so para rascunho, nunca direto para publicado.
4. **Horarios da `itbooster`**: seg, qua e sex, 9h e 18h, fuso America/Sao_Paulo.

## O que falta, em ordem de valor

1. **Bloco 4.3** - a referencia de estilo existe no banco, tem coluna `ativo`
   desde a migration 0021, e nunca chega ao gerador de imagem.
2. **Arte automatica com teto de creditos** - fechar o laco no `planMorning`.
   Hoje a arte e um clique humano por post. Sem teto, nao se liga isso.
3. **Bloco 2.2 / 2.4 / 2.5** - credencial do banco com fallback logado, marcar
   a marca como pendente quando a renovacao do token falhar, e varredura para
   garantir que nenhum token aparece em tela ou log.
4. **Colunas `ig_validado_em` e `ig_invalido`** - `publicavel-db.ts` le as duas,
   e NENHUMA migration as cria. O `catch` do arquivo cai no caminho degradado
   em toda chamada. Funciona por acidente, nao por desenho.
5. **Conectar o Instagram das outras sete marcas** - trabalho de configuracao.
6. **`MODELO_VIDEO_PADRAO`** - `seedance_2_0` nunca foi conferido contra o
   catalogo ao vivo. Video continua sem caminho automatico.

## O que o Nilton entregou em 08/12

- `bb6990d` botao "Voltar para rascunho", desfaz aprovacao.
- `536fdc9` rota `/api/media/servidor`: imagem ate 4MB sobe pelo servidor, sem
  CORS; dashboard conta Instagram pela conta da propria marca.
- `b5db179` remove o hover amarelo e o componente `cor-botoes`.
- `dcc3c52` logo novo e painel de primeiros passos organizado.

Nada dele esta pendente de merge: `master` local e `origin/master` conferem.
