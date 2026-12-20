# Plano de midia, 21/12/2026 a 31/03/2027

Escrito em 20/12/2026, depois que as oito marcas passaram a publicar. Todos os
numeros abaixo foram medidos contra o banco de producao e contra as telas da
Meta no mesmo dia, nao estimados.

## 1. Onde estamos

| o que | numero |
|---|---|
| marcas com Instagram conectado e validado | 8 de 8 |
| marcas que ja publicaram alguma vez | 5 (itbooster 17, jetsend 12, recapitule 12, freelancego 12, usetokia 10) |
| marcas que estreiam agora | 3 (assinaagora, darkemail, simpleszap) |
| posts publicados no total | 63 |
| rascunhos no banco | 882, dos quais 82 sao anteriores a 15/12 |
| posts com horario marcado | **zero** |
| horarios configurados | 20 por semana, somando as 8 marcas |
| creditos da Higgsfield | **7,84**, plano Ultra |
| contas de anuncios | 1 (`IT Booster Global`, id 1094077799650045), nunca usada |
| modo do app na Meta | **desenvolvimento**, todas as permissoes em acesso padrao |

Consumo de IA nos ultimos 30 dias: 1237 sugestoes, 71 imagens, 14 insights.

## 2. Pendencias, em ordem de urgencia

**P1. Creditos da Higgsfield quase no fim (7,84).** Em 30 dias saíram 71
imagens. Com as tres marcas novas entrando, o ritmo sobe para umas 100 por mes.
O saldo atual nao paga nem uma semana. O desvio pelo OpenRouter existe e esta
testado (`src/server/arte-orcamento.ts`), entao nao para tudo, mas a qualidade
cai sem ninguem decidir isso. **Acao: recarregar ou confirmar que o fallback e
o caminho oficial de janeiro.**

**P2. Nenhum post tem horario marcado.** Os 63 que sairam foram pelo gestor em
automatico, que publica rascunho do dia com midia. Funciona, mas significa que
o calendario nao manda em nada: os 20 horarios por semana estao configurados e
ociosos. **Acao: decidir se o calendario passa a mandar, ou se os horarios sao
so documentacao.**

**P3. Pauta velha, 82 cards anteriores a 15/12.** Vao ganhar arte e parar em
`pronta`. Custo: credito de arte gasto em texto de inicio de dezembro.
Concentracao: itbooster 18, freelancego 14, usetokia 13, jetsend 11,
recapitule 10, simpleszap 6, assinaagora 5, darkemail 5.
**Acao: arquivar em lote, ou revisar marca a marca.**

**P4. Seis marcas sem cidade.** So `assinaagora` e `itbooster` tem. Sem cidade
o mapa de concorrencia so consegue listar concorrente nacional, o que empobrece
o dossie que alimenta a pauta. **Acao: preencher as seis.**

**P5. App da Meta em modo desenvolvimento.** Ver secao 6; e o teto do produto.

**P6. LinkedIn parado.** Formulario da Community Management API, que pede razao
social e endereco registrados. Depois trocar client id e secret pelo app
dedicado `786ldmc2pl6uin` e ligar `LINKEDIN_COMMUNITY_API_APROVADA=on`.

**P7. Video nunca exercido com credito real.** `seedance_2_0` esta conferido no
catalogo, aceita 4 a 15s e 9:16, mas nenhum video saiu. O `mode: std` exige
plano Plus; se der erro de plano, mandar `mode: fast`.

**P8. Divida tecnica.** Post `failed` de 14/08 da usetokia, 23 funcoes
exportadas sem uso, 28 erros de lint, 15 arquivos sem commit em `remotion/`.

## 3. Redes: o que existe, o que nao existe

O pedido foi "publicar em todas as redes sociais". O estado real:

| rede | situacao | esforco para ligar |
|---|---|---|
| Instagram feed | **publica hoje** | pronto |
| Facebook | **as 10 Paginas existem, estao conectadas, e o app NAO publica nelas** | baixo: mesma Graph, mesmo token de Pagina, endpoint `/{page-id}/photos`. A permissao `pages_manage_posts` ja esta ativa |
| Instagram Stories e Reels | o estudio tem workflow de story e reel, mas a publicacao nao cobre | medio: `media_type=STORIES` e `REELS` na mesma API |
| LinkedIn | codigo existe, barrado de proposito | alto: depende de aprovacao externa (P6) |
| Threads | perfis existem no portfolio; a permissao `threads_business_basic` que temos serve so para anuncios | alto: precisa da Threads API propria |
| TikTok | **nao existe no codigo** | alto: integracao nova do zero |
| YouTube | **nao existe no codigo** | alto, e so faz sentido depois que o video funcionar (P7) |

**A oportunidade obvia e o Facebook.** Dobrar a presenca das 8 marcas sem
escrever uma linha de pauta nova, reaproveitando o post que ja vai para o
Instagram. E o unico item desta tabela que paga sozinho o trabalho de fazer.

## 4. Calendario hoje

| marca | horarios |
|---|---|
| itbooster | seg, qua, sex, as 9h e as 18h (6) |
| jetsend | seg, qua, sex, 14h (3) |
| simpleszap | seg, qua, sex, 16h (3) |
| usetokia | seg, qua, sex, 10h (3) |
| assinaagora | ter, qui, 16h (2) |
| darkemail | ter, qui, 11h (2) |
| freelancego | ter, qui, 14h (2) |
| recapitule | ter, qui, 10h (2) |

Nao ha colisao de horario entre marcas. A grade suporta **20 posts por semana**,
ou cerca de 87 por mes. Com 800 rascunhos vivos, a pauta nao e o gargalo: a
decisao e a arte sao.

## 5. Plano de conteudo, trimestre

**Janeiro: provar o ciclo completo.** Meta modesta de proposito, porque as tres
marcas novas nunca publicaram e o primeiro mes serve para achar o que quebra.

- Semana 1 (22 a 28/12): deixar o automatico rodar nas 8, observar. Fechar P1 e
  P3 antes de virar o ano, para nao gastar credito em pauta velha.
- Semana 2 (29/12 a 04/01): conteudo de virada de ano, que e a unica janela do
  trimestre em que todas as 8 marcas tem o mesmo assunto natural.
- Semanas 3 e 4: ligar o Facebook (secao 3) e medir se o alcance soma.

**Fevereiro: volume.** Com o ciclo provado, usar a grade inteira, 20 por semana.
Entrar com Stories, que e o formato mais barato de produzir e o que mais segura
frequencia.

**Marco: video.** Exercer `seedance_2_0` numa marca so, provavelmente
`usetokia`, que tem mais rascunho vivo e o maior repertorio visual. Se der
certo, estender. Reels e o unico formato que ainda tem alcance organico
desproporcional no Instagram.

Pilares ja configurados: 5 por marca, 6 na itbooster. Nao mexer neles neste
trimestre; eles nao sao o problema.

## 6. Plano de midia paga

**O estado e mais cru do que parece: existe uma conta de anuncios e ela nunca
rodou nada.** Nao ha campanha, nao ha pixel configurado para as marcas, nao ha
publico salvo. O Business Suite ja oferece turbinar um post existente, com
estimativa de 1,4 mil a 2,8 mil impressoes por R$7 ao dia.

Proposta de piloto, deliberadamente pequeno:

1. **Nao criar campanha nova.** Turbinar post organico que ja provou
   desempenho. A conta so tem 63 posts publicados; daqui a 30 dias havera dado
   suficiente para escolher por metrica, nao por gosto.
2. **Uma marca por vez.** Comecar pela `itbooster`, que tem mais publicados (17)
   e e a marca guarda-chuva. O aprendizado dela serve para as outras sete.
3. **Teto baixo e explicito.** R$7 a R$10 por dia, por 7 dias, por marca. Total
   de piloto: R$50 a R$70. O objetivo nao e vender, e descobrir custo por
   clique real no nosso nicho.
4. **Medir uma coisa so:** custo por clique no site. Nao perseguir conversao com
   esse orcamento, nao da amostra.

**O que falta antes de gastar o primeiro real:**
- confirmar metodo de pagamento na conta de anuncios
- pixel ou Conversions API nos sites das marcas (hoje nao ha evidencia de nenhum)
- pagina de destino que aguente o clique: o anuncio leva para onde?

**Automatizar anuncios pelo estudio e possivel, mas nao agora.** As permissoes
`ads_management` e `ads_read` ja estao ativas no app. O que bloqueia escala e o
`Marketing API Access Tier`, hoje em **acesso limitado**. Fazer upgrade so vale
depois que o piloto manual provar que ha o que automatizar.

## 7. Certificacoes

Separadas em dois grupos, porque so o primeiro destrava dinheiro.

### Grupo A, da plataforma. Destravam o produto.

**A1. Verificacao de negocio da Meta (Business Verification).** Gratis, costuma
levar de 1 a 3 dias uteis, pede CNPJ e comprovante de endereco. E
pre-requisito de quase tudo abaixo, e duas permissoes que ja usamos
(`public_profile` e `email`) aparecem hoje com "verificacao necessaria".
**Fazer primeiro. Sem ela as outras nao andam.**

**A2. Acesso avancado (App Review) para as permissoes do estudio.** Hoje
`instagram_content_publish`, `instagram_basic`, `pages_show_list`,
`pages_read_engagement` e `business_management` estao todas em **acesso
padrao**, e nenhuma teve analise solicitada. Acesso padrao funciona para ativos
que nos mesmos administramos, que e exatamente o caso de hoje, e por isso os 63
posts sairam. **O teto aparece no dia em que um cliente for conectar a conta
dele:** nao vai funcionar. Enquanto o estudio for ferramenta interna da IT
Booster, pode esperar. No minuto em que virar produto vendido, vira bloqueio.

**A3. Sair do modo desenvolvimento.** Consequencia de A1 e A2, nao uma tarefa
separada.

**A4. Upgrade do Marketing API Access Tier**, de limitado para padrao. So
depois do piloto de midia paga (secao 6).

**A5. LinkedIn Community Management API.** Mesma coisa de P6. Vale lembrar que
o LinkedIn so concede essa API a app que nao tenha nenhum outro produto
habilitado, por isso o app dedicado.

**A6. Meta Verified para empresas.** Selo, suporte prioritario e protecao de
identidade. E assinatura mensal por Pagina, entao com 10 Paginas o custo
multiplica. Vale no maximo para a `itbooster`, e so quando houver volume de
mensagem que justifique o suporte. **Baixa prioridade.**

### Grupo B, profissionais. Valem como prova social e como conhecimento.

| certificacao | custo | por que |
|---|---|---|
| Meta Blueprint, Media Buying Professional | exame pago, cerca de US$150 | a unica com peso real de mercado em trafego pago Meta |
| Google Ads Search e Measurement (Skillshop) | gratis | se entrar Google Ads no plano; hoje nao esta |
| Google Analytics 4 (Skillshop) | gratis | util agora, porque sem medicao o piloto de midia paga nao conclui nada |
| HubSpot Content Marketing | gratis | mais teorico, bom para padronizar vocabulario do time |

**Recomendacao honesta:** o GA4 gratuito tem retorno imediato, porque amarra com
o buraco de medicao da secao 6. O Blueprint so compensa se a IT Booster for
vender gestao de trafego como servico; para uso interno, o conhecimento do
exame nao muda o resultado de um piloto de R$70.

## 8. Ordem sugerida de execucao

1. Recarregar Higgsfield ou assumir o fallback (P1)
2. Arquivar a pauta velha (P3)
3. Preencher cidade das 6 marcas (P4)
4. Verificacao de negocio na Meta (A1), que roda em paralelo sem travar nada
5. Ligar publicacao no Facebook (secao 3), o melhor retorno por esforco
6. Piloto de midia paga na itbooster, R$7 por dia, 7 dias (secao 6)
7. Decidir o papel do calendario (P2)
8. Video em uma marca (P7)
9. LinkedIn, quando os dados cadastrais estiverem a mao (P6)
