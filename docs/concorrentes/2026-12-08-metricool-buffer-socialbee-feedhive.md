# O que dá para aproveitar de Metricool, Buffer, SocialBee e FeedHive

Lido em 08/12/2026, direto das páginas públicas dos quatro produtos.

## O que mais importa: dois deles abrem o produto lendo o site do cliente

Essa foi a convergência mais forte da pesquisa, e valida o pedido que originou
este documento.

**SocialBee**, passo 1 de 4 do onboarding: *"Adicione seu site. O Copilot lê os
detalhes do seu negócio para entender sua marca, tom e público. Sem site?
Responda algumas perguntas num chat curto, e o Copilot usa suas respostas como
ponto de partida."*

**FeedHive**, passo 1 de 3: *"Aprende sua marca. O FeedHive estuda seu site e
suas redes para aprender sua voz e o que você vende."*

Os dois tratam isso como a **primeira coisa que o produto faz**, não como um
campo escondido na configuração. O motivo é claro: tudo que vem depois
(categorias de conteúdo, legenda, escolha de rede) fica melhor quando o agente
sabe o que a empresa vende.

> Implementado em 08/12/2026: botão "Estudar o site" na marca, que grava a
> descrição e um dossiê (oferta, público, diferenciais, palavras da casa,
> palavras a evitar, lacunas) e injeta isso no prompt do redator.

Detalhe do SocialBee que vale copiar e **ainda não temos**: o *fallback* por
chat quando não há site. Hoje, sem site, o nosso botão só avisa que não há o
que ler.

## O posicionamento do FeedHive é um alerta estratégico

O FeedHive virou a chave inteira do produto para **"deixe seu agente de IA
cuidar das suas redes"**. Ele não é um app com IA dentro: é uma camada de
ferramentas que ChatGPT, Claude, **Claude Code**, OpenClaw e Grok operam de
fora, via MCP e API.

Oferecem instalação de uma linha:

    npx @feedhive/setup-claude-code

E um conector oficial no diretório do Claude. O Buffer segue na mesma direção,
com ícones de Claude, ChatGPT e Cursor na primeira dobra da home.

**Por que isso importa para nós:** o Marketing Studio já é operado de dentro do
Claude Code no dia a dia. Expor as nossas operações como um servidor MCP
(listar pauta, aprovar card, agendar, ler relatório) seria um caminho natural, e
é para onde o mercado está indo. Fica anotado como direção, não como tarefa.

## Funcionalidades que eles têm e nós não

| O que | De quem | Comentário |
|---|---|---|
| **Categorias de conteúdo** | SocialBee | A IA propõe categorias (ex.: bastidores, prova social, educativo), a pessoa aceita ou remove, e cada post nasce dentro de uma. Garante equilíbrio de pauta em vez de dez posts do mesmo tipo. É barato de implementar e muda a qualidade do plano. |
| **Caixa de entrada** | Metricool | Comentários e mensagens das redes num lugar só. É um produto inteiro à parte; só faria sentido depois que publicar estiver sólido. |
| **Reciclar o que funcionou** | FeedHive | Sugere republicar posts antigos de bom desempenho. Depende de termos histórico de métricas, que ainda não temos. |
| **Nota do texto antes de publicar** | FeedHive | Um "writing score" no compositor. Combina com o nosso quadro: seria mais um item de checklist na Redação, com lastro real. |
| **Link na bio rastreável** | Metricool | Smartlinks com medição de clique. Fora do nosso escopo atual. |
| **Melhor horário para postar** | Buffer, Metricool | **Temos a estrutura e ela está vazia:** nenhuma das 8 marcas tem horário cadastrado em `brand_timeslots`. Antes de inventar recomendação por IA, vale preencher o básico. |
| **Relatórios com leitura por IA** | Metricool | "Os números estão lá; o trabalho é o tempo de transformá-los em algo útil." Temos a tela de Relatórios; falta a leitura. |
| **Colaborador por marca** | Metricool | Dar acesso de uma marca a um cliente sem expor as outras. Temos papéis; não temos escopo por marca para convidado externo. |

## O que já fazemos tão bem ou melhor

- **Fila de aprovação com selo de quem aprovou.** O "Content Approval Dashboard"
  do SocialBee é o equivalente, e o nosso tem cronômetro por card e gestor
  automático, que eles não têm.
- **Workflow por departamento.** Nenhum dos quatro mostra o trabalho passando
  por etapas com responsável. Eles têm rascunho e aprovado, e só.
- **Influenciadores de UGC como personagens fixos.** Não encontrei equivalente
  em nenhum dos quatro.
- **Mapa de concorrência com analista nomeado.** O SocialBee tem comparação de
  produto (ele contra Hootsuite e Later), não análise do mercado do cliente.

## Design

Nada de marcante a copiar. Os quatro usam o mesmo vocabulário visual de SaaS:
hero com headline grande, faixa de logos de clientes conhecidos, três a quatro
passos numerados, tabela comparativa. O passo numerado do SocialBee e do
FeedHive é bem feito e já inspirou a numeração das etapas do nosso quadro.

Um detalhe honesto: os quatro deixam a prova social (logos de Adidas, Metallica,
Spotify, Forbes) logo abaixo da dobra. É eficaz para eles e não se aplica a nós
no momento.

## Ordem que eu sugeriria

1. **Categorias de conteúdo** (SocialBee). Barato, melhora a pauta de imediato.
2. **Preencher os horários das marcas.** A tabela existe e está vazia; é
   trabalho de configuração, não de código.
3. **Nota do texto na Redação** (FeedHive), como item de checklist.
4. **Leitura por IA nos relatórios** (Metricool).
5. **MCP do Marketing Studio** (FeedHive, Buffer). Maior esforço, mas é a
   direção do mercado e casa com como o produto já é operado aqui.
