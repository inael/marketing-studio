# Pilares de conteúdo

Status: proposta
Data: 08/12/2026

## Por que

Hoje a pauta nasce de duas fontes (notícia e concorrente) na proporção fixa de
2 para 1, escrita no código do `planMorning`. Não há como uma marca dizer "eu
quero falar mais dos meus serviços e menos de notícia", e não há nada que
garanta variedade: oito pautas de notícia seguidas são um resultado possível e
ninguém percebe.

O conceito que o mercado usa para isso se chama **pilar de conteúdo**.

## O que a pesquisa diz

Lido em 08/12/2026 em Sprout Social, Later, Brandwatch, SocialPilot e
Metricool. Fontes são blogs de fornecedores de ferramenta, então servem como
ponto de partida, não como lei.

- **3 a 5 pilares, nunca mais.** Acima disso a mensagem da marca dilui
  (Sprout, Brandwatch).
- **Todo post amarra em um pilar.** Post fora de pilar é post sem intenção
  (Siteimprove).
- **Pilares se revisam.** Não são estrutura fixa para sempre (Later, 2026).
- **O bom pilar fica na interseção** entre o que a marca sabe, o que o público
  quer e o que o dado sustenta (Brandwatch).
- **40% dos consumidores pedem mais conteúdo educativo** sobre produtos e
  serviços (Sprout, Q1 2026 Pulse Survey).
- **O público quer conteúdo feito por gente** como foco principal da marca
  (Sprout, 2026 Social Media Content Strategy Report).
- **Constância importa mais que volume** (Buffer, 2026, citado pelo
  SocialPilot).
- Pilares comuns citados: educativo, comunidade, bastidores, série episódica,
  promocional/produto, trendspotting.

Observação: a divisão **fixo contra dinâmico** não aparece com esse nome em
nenhuma fonte. É conclusão nossa, e a pesquisa a sustenta: o Sprout separa
"trendspotting" dos demais justamente porque ele depende do que está
acontecendo lá fora, enquanto bastidores e produto dependem só da empresa.

## O esqueleto proposto

Cinco pilares, no limite superior do que a pesquisa recomenda. Os três
primeiros são fixos; os dois últimos buscam sinal na hora.

| Pilar | Tipo | Peso | De onde sai o assunto |
|---|---|---|---|
| **Serviço** | fixo | 2 | O que a empresa vende, do dossiê do site |
| **Prova** | fixo | 1 | Caso de sucesso, número, depoimento |
| **Bastidor** | fixo | 1 | Time, rotina, influencer da marca |
| **Notícia** | dinâmico | 2 | Fontes RSS e sinais do dia |
| **Concorrente** | dinâmico | 1 | Posts que renderam na conta do concorrente |

Peso é proporção, não cota rígida: num ciclo de 7 posts a distribuição sai
2 Serviço, 1 Prova, 1 Bastidor, 2 Notícia, 1 Concorrente.

Por que esses pesos: **Serviço e Notícia pesam 2** porque são os dois extremos
que sustentam o feed, um dizendo o que a empresa faz e outro mostrando que ela
está no presente. **Prova pesa 1** porque caso de sucesso em excesso vira
autoelogio. **Bastidor pesa 1** e é o que atende ao "conteúdo feito por gente"
do relatório do Sprout. **Concorrente pesa 1** porque é inspiração, não pauta
própria.

O conjunto acima é só o padrão de fábrica. Cada marca edita o seu.

## Requisitos

### P1. O esqueleto mora na marca

P1.1 — O SISTEMA DEVE permitir que cada marca tenha seu próprio conjunto de
pilares, com nome, tipo, peso e descrição.

P1.2 — QUANDO uma marca for criada, O SISTEMA DEVE semeá-la com o esqueleto
padrão, para que ela nunca comece sem nenhum pilar.

P1.3 — O SISTEMA DEVE avisar QUANDO a marca passar de 5 pilares ativos,
citando o motivo (diluição da mensagem), sem impedir.

P1.4 — O SISTEMA NÃO DEVE permitir que a marca fique com zero pilar ativo: sem
pilar não há como decidir sobre o que escrever.

### P2. Fixo e dinâmico se comportam diferente

P2.1 — ONDE o pilar for **fixo**, O SISTEMA DEVE tirar o assunto do que já
sabe sobre a marca (dossiê do site, casos, influencers), sem buscar nada fora.

P2.2 — ONDE o pilar for **dinâmico**, O SISTEMA DEVE buscar sinal no momento
da geração (fontes da marca, posts de concorrente).

P2.3 — QUANDO um pilar dinâmico não encontrar sinal que preste, O SISTEMA DEVE
deixar a vaga vazia e dizer isso, em vez de inventar uma tendência. Pauta
inventada com cara de notícia é o pior resultado possível: parece informação e
não é.

P2.4 — QUANDO a vaga de um pilar dinâmico ficar vazia, O SISTEMA DEVE oferecer
preenchê-la com o pilar fixo de maior peso, mediante confirmação.

### P3. O pilar acompanha o post

P3.1 — O SISTEMA DEVE gravar em cada post de qual pilar ele nasceu.

P3.2 — O SISTEMA DEVE mostrar o pilar no card do workflow e no calendário.

P3.3 — O SISTEMA DEVE mostrar a distribuição real por pilar do período, ao
lado da planejada, para que o desvio apareça.

### P4. A distribuição é proporcional, não rígida

P4.1 — DADO um número de posts do ciclo e os pesos dos pilares ativos, O
SISTEMA DEVE distribuir as vagas proporcionalmente, sem deixar pilar ativo de
peso maior que zero fora quando houver vagas suficientes.

P4.2 — QUANDO as vagas não dividirem exatamente, O SISTEMA DEVE dar a sobra ao
pilar de maior peso, e desempatar pela ordem definida na marca.

## Fora de escopo

- Sugerir pilares por IA a partir do dossiê. Vem depois do esqueleto manual
  funcionar.
- Pilar por rede social (o Sprout nota que trendspotting rende mais no TikTok
  que no LinkedIn). Só faz sentido quando publicarmos em mais de uma rede.
- Os cinco tipos de gancho do Later. São sobre como ABRIR o texto, não sobre
  o que escrever; entram na Redação, não no pilar.

## Como saber que funcionou

1. Nenhuma marca com zero pilar.
2. Todo post novo nasce com um pilar gravado.
3. A distribuição real de um mês fica perto da planejada.
4. Nenhuma pauta de pilar dinâmico inventada sem sinal de origem.

## Fontes

- https://sproutsocial.com/insights/social-media-content-pillars/
- https://later.com/blog/content-pillars-social-strategy/
- https://www.brandwatch.com/blog/content-pillars/
- https://www.socialpilot.co/blog/social-media-content-pillars
- https://metricool.com/content-pillars/
