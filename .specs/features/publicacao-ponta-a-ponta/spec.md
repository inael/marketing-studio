# Publicação ponta a ponta

Status: proposta
Autor: Inael, com apoio do Claude
Data: 08/12/2026

## O problema, medido

Consulta ao banco de produção em 08/12/2026:

| Medida | Valor |
|---|---|
| Posts publicados desde 14/08/2026 | **1** |
| Rascunhos acumulados | 43 |
| Aprovados esperando | 1 |
| Falhados | 1 |
| Marcas ativas | 8 |
| Marcas com Instagram no banco | **0** |
| Horários de publicação cadastrados | **0** |
| Marcas com cidade preenchida | 1 |

A única marca que publica é a `itbooster`, e por variável de ambiente
(`META_ITBOOSTER_*`), não pelo banco. As outras sete geram pauta sem ter por
onde sair.

Em quatro meses o sistema produziu 43 rascunhos e publicou 1 post. O gargalo
não é falta de funcionalidade: é que a saída está fechada e a produção não
sabe disso.

### O que a pesquisa de concorrentes acrescentou

No SocialBee, **conectar as redes é o passo 2 de 4**, antes de qualquer
conteúdo ser gerado. O produto se recusa a produzir para um canal que não
existe. Ver `docs/concorrentes/2026-12-08-metricool-buffer-socialbee-feedhive.md`.

## O que já existe e não está ligado

Levantado no código em 08/12/2026, para a spec não mandar construir o que já
está construído:

- **`referencias_estilo`** (migration 0010) tem tabela, tela em
  `/marcas/[slug]/referencias` e módulo `src/server/referencias.ts`. Nenhum
  gerador de imagem a consulta. O estilo está cadastrado e vai para o lixo.
- **`influencers`** (migration 0016) chega ao prompt só pelo caminho manual
  (`posts/actions.ts` → `promptComPersonagem`). O autopilot e a fila de agentes
  nunca escolhem um rosto.
- **`personagens` + `personagem_fotos`** (migration 0010) é um segundo sistema
  de personagem, anterior ao de influencers. Os dois coexistem.
- **`brand_timeslots`** tem tabela, tela e lógica de agendamento. Está vazia.

## Fora de escopo

- Caixa de entrada de comentários e mensagens.
- Link na bio rastreável.
- Reciclagem de posts antigos por desempenho.
- Servidor MCP do Marketing Studio (vale, mas depois de um ciclo fechar).
- Redesenho do workflow de 9 etapas (proposto à parte).

## Requisitos

### R1. As credenciais moram no banco

R1.1 — ONDE uma marca tem credencial de rede social, O SISTEMA DEVE lê-la da
tabela `brands`, e não de variável de ambiente.

R1.2 — QUANDO existir variável de ambiente `META_<SLUG>_*` para uma marca que
já tem credencial no banco, O SISTEMA DEVE usar a do banco e registrar no log
que a variável foi ignorada.

R1.3 — O SISTEMA DEVE oferecer uma migração única que leia as variáveis de
ambiente existentes e grave as credenciais correspondentes no banco, para que a
marca `itbooster` não perca a publicação na virada.

R1.4 — O SISTEMA NÃO DEVE exibir token de acesso em tela, log, relatório ou
mensagem de erro. Campos de token aparecem mascarados e só aceitam escrita.

### R2. Sem canal conectado, não se gera nada

Esta é a regra que protege o crédito.

R2.1 — ONDE uma marca não tiver pelo menos um canal publicável, O SISTEMA NÃO
DEVE gerar pauta, legenda ou imagem para ela, nem por autopilot, nem por cron,
nem pela fila de agentes.

R2.2 — Uma marca é *publicável* QUANDO tiver, ao mesmo tempo: credencial de
pelo menos uma rede gravada no banco, credencial validada contra a API da rede
nos últimos 30 dias, e pelo menos um horário em `brand_timeslots`.

R2.3 — QUANDO a geração for bloqueada por R2.1, O SISTEMA DEVE registrar o
motivo e mostrá-lo na marca, nomeando o que falta ("sem conta conectada", "sem
horário", "token expirado em <data>").

R2.4 — QUANDO uma pessoa pedir geração manualmente para uma marca não
publicável, O SISTEMA DEVE avisar que o post não terá como ser publicado e
permitir seguir mesmo assim. A trava automática protege o crédito gasto sem
ninguém olhando; ela não deve impedir o trabalho de quem está olhando.

R2.5 — O SISTEMA DEVE mostrar em Primeiros Passos quantas marcas estão
bloqueadas e por quê.

### R3. Conectar funciona, ou diz por que não

R3.1 — QUANDO uma pessoa clicar em conectar uma rede, O SISTEMA DEVE abrir o
fluxo OAuth daquela rede e, ao voltar, gravar a credencial no banco.

R3.2 — SE o OAuth falhar, ENTÃO O SISTEMA DEVE mostrar a mensagem que a rede
devolveu, sem traduzir para um "erro ao conectar" genérico.

R3.3 — O SISTEMA DEVE oferecer o caminho manual: um pedido pronto para colar no
Claude Code e campos para colar id e token de volta. *(Entregue em `ab4e128`.)*

R3.4 — ANTES de gravar qualquer credencial, O SISTEMA DEVE conferi-la contra a
API da rede, e não gravar quando a conferência falhar. *(Entregue em `ab4e128`
para o Instagram.)*

R3.5 — O SISTEMA DEVE reconferir as credenciais de todas as marcas uma vez por
dia e marcar como pendente a que falhar, para que o bloqueio de R2 entre em
vigor antes de a publicação quebrar.

### R4. Horário de publicação

R4.1 — QUANDO uma marca for conectada e não tiver nenhum horário, O SISTEMA
DEVE propor um conjunto inicial de horários e deixar a pessoa aceitar ou
ajustar.

R4.2 — O SISTEMA DEVE tratar marca sem horário como não publicável (R2.2).

### R5. Os rostos que aparecem nas publicações

R5.1 — O SISTEMA DEVE permitir marcar influencers da marca como ativos para
rodízio.

R5.2 — ONDE houver influencer ativo, O SISTEMA DEVE usar um deles numa
proporção configurável dos posts da marca (padrão: 1 a cada 4).

R5.3 — O SISTEMA DEVE escolher o influencer da vez pelo que apareceu há mais
tempo, para que um rosto não domine o feed.

R5.4 — QUANDO um influencer for usado, O SISTEMA DEVE gravar isso no post e
mostrar de quem é o rosto no card do workflow.

R5.5 — O SISTEMA DEVE usar a mesma descrição de aparência toda vez que o mesmo
influencer aparecer, para que a pessoa seja reconhecível entre um post e outro.

### R6. Estilo visual deixa de ficar em aberto

R6.1 — O SISTEMA DEVE permitir marcar referências de estilo da marca como
ativas.

R6.2 — QUANDO gerar uma imagem para uma marca com referência de estilo ativa, O
SISTEMA DEVE incluir essa referência no pedido ao gerador.

R6.3 — ONDE a marca não tiver nenhuma referência ativa, O SISTEMA DEVE avisar
na tela que as imagens sairão em estilo livre, e nomear onde cadastrar.

R6.4 — O SISTEMA DEVE mostrar, no post gerado, qual referência de estilo foi
usada.

### R7. O entulho sai da frente

R7.1 — O SISTEMA DEVE permitir arquivar em lote os rascunhos anteriores a uma
data escolhida.

R7.2 — O SISTEMA NÃO DEVE contar rascunho arquivado como atrasado no quadro.

R7.3 — QUANDO a configuração do ciclo mudar, O SISTEMA DEVE recontar o prazo dos
cards a partir da mudança, para que um card de agosto não apareça com meses de
atraso contra um ciclo criado esta semana.

## Decisões pendentes

**D1. Dois sistemas de personagem.** `personagens` (0010) e `influencers`
(0016) fazem a mesma coisa. Manter os dois duplica a manutenção e deixa a
pessoa sem saber onde cadastrar. Proposta: `influencers` fica, `personagens`
sai depois de migrar o que houver nela. **Precisa da decisão do Inael.**

**D2. Proporção padrão do rodízio de rostos.** Proposto 1 em 4. Precisa de
confirmação.

**D3. Trecho truncado.** A mensagem que originou esta spec terminou em "Ou",
cortada. O último assunto pode estar incompleto.

## Como saber que funcionou

A medida não é funcionalidade entregue, é o número lá de cima mudando:

1. Uma marca publica sozinha, sem ninguém empurrar, por sete dias seguidos.
2. Nenhuma geração roda para marca sem canal (verificável no log de consumo).
3. Zero rascunho com mais de 30 dias no quadro.
4. Toda imagem gerada no período cita uma referência de estilo.
