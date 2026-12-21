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

**P1. Creditos da Higgsfield no fim (7,84). RESOLVIDO POR DECISAO em 20/12.**
O Inael escolheu nao recarregar: quando a Higgsfield secar, a arte sai pelo
OpenRouter. Nada a fazer, porque isso **ja esta em vigor**: o piso de saldo e
100 e o saldo e 7,84, entao a automacao ja nao encosta na Higgsfield. O desvio
esta ligado e configurado (`openrouter_arte = on`, chave presente, modelo
`google/gemini-nano-banana-3`), com teto de 20 imagens por dia, cerca de
setenta e dois centavos de dolar. **Consequencia aceita: a estetica das marcas
muda de provedor em janeiro.**

**P2. Nenhum post tem horario marcado.** Os 63 que sairam foram pelo gestor em
automatico, que publica rascunho do dia com midia. Funciona, mas significa que
o calendario nao manda em nada: os 20 horarios por semana estao configurados e
ociosos. **Acao: decidir se o calendario passa a mandar, ou se os horarios sao
so documentacao.**

**P3. Pauta velha. FEITO em 20/12: 57 arquivados.** Dos 82 anteriores a 15/12,
**57 nao tinham arte e foram arquivados** (`arquivado_por = limpeza-20-12-2026`),
o que cumpre o objetivo de nao gastar credito com texto velho. Os outros **25
ja tinham arte gerada e foram preservados de proposito**: arquiva-los jogaria
fora credito ja pago, o oposto do que a limpeza queria. Esses 25 seguem no
fluxo e podem ser publicados ou descartados um a um.
Depois da limpeza o banco tem 35 rascunhos vivos, 59 arquivados, 63 publicados.

**P4. Cidade das marcas. FEITO em 20/12, com uma ressalva.** As seis vazias
foram preenchidas com **Brasilia**, e a evidencia veio dos proprios sites:
`jetsend` e `usetokia` publicam o CNPJ **40.949.316/0001-49** e o CEP
**71950-904**, que e do DF. O dossie da `itbooster` tambem menciona Brasilia.

**A ressalva:** `assinaagora` e `itbooster` ja estavam gravadas como
**Sao Paulo**, e nao foram alteradas, porque alguem as digitou. Ou a sede e
Brasilia e essas duas estao erradas, ou sao mercados-alvo deliberados. Decidir
isso e de quem sabe; o mapa de concorrencia usa a cidade para achar
concorrente local, entao o valor errado traz o concorrente errado.

**P5. App da Meta em modo desenvolvimento.** Ver secao 6; e o teto do produto.

**P6. LinkedIn parado.** Formulario da Community Management API, que pede razao
social e endereco registrados. Depois trocar client id e secret pelo app
dedicado `786ldmc2pl6uin` e ligar `LINKEDIN_COMMUNITY_API_APROVADA=on`.

**P7. Video nunca exercido com credito real.** `seedance_2_0` esta conferido no
catalogo, aceita 4 a 15s e 9:16, mas nenhum video saiu. O `mode: std` exige
plano Plus; se der erro de plano, mandar `mode: fast`.

**P8. Divida tecnica. Em grande parte fechada em 20/12.**

- ~~Post `failed` de 14/08~~ **arquivado**. Nao foi devolvido para rascunho de
  proposito: com o gestor em automatico, devolver poderia publicar sozinho um
  texto de agosto sem ninguem revisar. O banco agora tem **zero** `failed`.
- ~~15 arquivos sem commit em `remotion/`~~ **commitados** (`ede2e48`): 24
  arquivos, 2526 linhas, sem os 20 MB de mp3 e mp4, que o `.gitignore` ja
  excluia por serem derivados do render.
- **Lint: de 28 erros para 24.** Corrigidos os seguros (aspas em CloseScene,
  `<a>` para `<Link>` em create-form, supressao documentada em page.tsx). Os
  24 restantes sao de duas familias e **nao foram tocados de proposito**: uns
  15 sao `no-explicit-any` em arquivos de teste, onde o `any` e mock; os
  outros 9 sao regras novas do React Compiler (`setState` dentro de efeito,
  funcao impura no render) em seis componentes que leem DOM ou
  `sessionStorage` depois da hidratacao. O padrao ali e intencional e nao
  produz bug observavel; refatorar seis componentes as cegas, sem teste de
  interface, trocaria divida cosmetica por risco real.
- **Atencao com `eslint --fix` neste repo.** Rodado em 20/12, ele trocou dois
  comentarios `eslint-disable-next-line` legitimos por `{ }`, quebrando a
  supressao e deixando JSX vazio em `entrar/page.tsx` e `side-nav.tsx`. Foi
  revertido. **Conferir o diff sempre que usar `--fix` aqui.**
- 23 funcoes exportadas sem uso: seguem como divida conhecida, pelo motivo ja
  registrado (sao CRUD que a proxima tela pode usar).
- As quatro branches do Nilton continuam no GitHub, mergeadas. Nao foram
  apagadas porque sao de outra pessoa e nao atrapalham nada.

## 3. Redes: o que existe, o que nao existe

O pedido foi "publicar em todas as redes sociais". O estado real:

| rede | situacao | esforco para ligar |
|---|---|---|
| Instagram feed | **publica hoje** | pronto |
| Facebook | **ligado em 20/12**: o post que vai para o Instagram sai tambem na Pagina | feito, ver `src/server/publicar-facebook.ts` |
| Instagram Stories e Reels | o estudio tem workflow de story e reel, mas a publicacao nao cobre | medio: `media_type=STORIES` e `REELS` na mesma API |
| LinkedIn | codigo existe, barrado de proposito | alto: depende de aprovacao externa (P6) |
| Threads | perfis existem no portfolio; a permissao `threads_business_basic` que temos serve so para anuncios | alto: precisa da Threads API propria |
| TikTok | **nao existe no codigo** | alto: integracao nova do zero |
| YouTube | **nao existe no codigo** | alto, e so faz sentido depois que o video funcionar (P7) |

**O Facebook foi ligado no mesmo dia deste plano** (commit `83931be`). Dobra a
presenca das 8 marcas sem escrever uma linha de pauta nova. Tres coisas a saber
sobre como ficou:

- **O eco nunca derruba o Instagram.** Quando a publicacao no Facebook roda, o
  post ja esta no ar; falha vira linha em `publish_logs`, nao post `failed`.
- **Story e reel ficam de fora**, porque o feed do Facebook cortaria o vertical.
- **Ligar e desligar e uma chave:** `facebook_publicar` em `app_settings`,
  valor `on`. Sem ela, nada muda.

No caminho apareceu uma armadilha que vale mais do que a feature. A rota de
OAuth **nao pedia `pages_manage_posts`**. Sete marcas publicavam na Pagina por
heranca de autorizacoes antigas (51 escopos no token) e a `recapitule`, com
token mais recente, dava 403 (35 escopos). Reconectar qualquer uma das sete
teria quebrado a publicacao no Facebook sem relacao visivel com o que foi
mexido. O escopo agora e pedido explicitamente. **A regra que fica: permissao
nova entra na lista de `SCOPES` no mesmo commit da funcionalidade, nunca
confiando no que o token ja traz.**

Para provar sem publicar: `node scripts/diag-facebook.mjs` sobe uma foto com
`published=false` em cada Pagina, o que exerce token, permissao e endpoint sem
nada aparecer no feed.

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

**Corrigido em 21/12/2026, olhando as telas em vez de deduzir.** A frase
anterior aqui dizia que nao havia pixel nem forma de pagamento. Estava errada
nas duas pontas. A conta de anuncios 1094077799650045 tem cartao cadastrado
(MasterCard final 8925) e R$ 260,09 de saldo, com limite de gasto da conta em
R$ 260,00 e limite diario de R$ 257,74. O Gerenciador de Eventos tem oito
conjuntos de dados, e o da `usetokia` esta recebendo eventos hoje. O que e
verdade e que **a conta nunca rodou campanha**: nao ha anuncio ativo nem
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

**O que falta antes de gastar o primeiro real** (lista encurtada em 21/12):
- ~~confirmar metodo de pagamento~~ — feito, cartao e saldo conferidos na tela
- **pixel nos sites: meio resolvido, e o "meio" importa.** Conferidos os oito
  conjuntos de dados, eventos dos ultimos 28 dias:

  | Conjunto | Integracao | Eventos em 28 dias |
  |---|---|---|
  | Tokia - usetokia.com | Meta Pixel | **238** |
  | IT Booster - Negocio Inteligente | Meta Pixel | 5 |
  | IT Booster Fabrica de Apps | nenhuma | 0 |
  | IT Booster Master (270363...) | nenhuma | 0 |
  | DarkEmail Pixel | nenhuma | 0 |
  | IT Booster Mensageria | nenhuma | 0 |
  | IT Booster CTWA SDR | nenhuma | 0 |
  | IT Booster Master (839701...) | nenhuma | 0 |

  Ou seja: **um site mede, sete nao.** Seis dos oito conjuntos nao tem nem
  integracao configurada, so existem como registro. E os nomes nao cobrem as
  oito marcas: nao ha conjunto para `jetsend`, `simpleszap`, `recapitule`,
  `freelancego` nem `assinaagora`.

  Consequencia direta para o piloto: **comecar pela `usetokia`, nao pela
  `itbooster`.** A secao 6 recomendava a `itbooster` por ter mais posts
  publicados, mas o pixel dela registrou 5 eventos em 28 dias, o que nao mede
  nada. Gastar na marca que nao mede e pagar para nao aprender.
- pagina de destino que aguente o clique: o anuncio leva para onde?
- **a decisao de gastar.** Tudo o que era bloqueio tecnico caiu; o que sobra e
  autorizar o primeiro real.

**Automatizar anuncios pelo estudio e possivel, mas nao agora.** As permissoes
`ads_management` e `ads_read` ja estao ativas no app. O que bloqueia escala e o
`Marketing API Access Tier`, hoje em **acesso limitado**. Fazer upgrade so vale
depois que o piloto manual provar que ha o que automatizar.

## 7. Certificacoes

Separadas em dois grupos, porque so o primeiro destrava dinheiro.

### Grupo A, da plataforma. Destravam o produto.

**A1. Verificacao de negocio da Meta. JA ESTA FEITA.** Descoberto em
21/12/2026 lendo o portfolio: status **Verificada desde 23 de junho de 2026**,
razao social IT BOOSTER GLOBAL LTDA, CNPJ 40949316000149, endereco QS Rua 210
Lote 40 Torre A Sala 408, Brasilia DF 71950-904. A versao anterior deste
documento mandava "fazer primeiro" uma tarefa que ja estava concluida ha seis
meses. O erro veio de deduzir pelo aviso de "verificacao necessaria" em duas
permissoes, em vez de abrir a tela do portfolio.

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

**A5. LinkedIn Community Management API. SOLICITADA EM 21/12/2026.** O
formulario de Development Tier foi enviado pelo app dedicado `IT Booster Pages`
(client id 786ldmc2pl6uin, criado em 11/12, empresa ja verificada no portal).
Dados enviados: razao social IT BOOSTER GLOBAL LTDA, endereco registrado de
Brasilia, Brasil, caso de uso **Direct Advertiser** (as oito marcas sao da
propria IT Booster), com Page management e Page analytics marcados.

Aviso de execucao: o botao de envio desse formulario e rotulado **"Next"**, nao
"Submit". A intencao era parar antes do envio; o clique em Next enviou. O
conteudo estava correto e conferido, mas quem mexer nele de novo precisa saber
disso.

Proximo passo e do Inael, nao do codigo: vai chegar um email da **Microsoft
Vetting Services** no email comercial pedindo verificacao. Sem responder, o
pedido nao anda. Vale lembrar que o LinkedIn so concede essa API a app que nao
tenha nenhum outro produto habilitado, por isso o app dedicado.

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

## 8. Ordem de execucao

Feito em 20/12, no mesmo dia do plano:

- ~~Decidir o destino da arte (P1)~~ OpenRouter assumido, ja em vigor
- ~~Arquivar a pauta velha (P3)~~ 57 arquivados, 25 com arte preservados
- ~~Ligar publicacao no Facebook~~ commit `83931be`, mais a correcao do escopo

- ~~Cidade das marcas (P4)~~ seis preenchidas com Brasilia
- ~~Post `failed` e arquivos do remotion (P8)~~ arquivado e commitado
- ~~Escopo `pages_manage_posts`~~ pedido na rota e regravado nas oito marcas

**O estado em 20/12, as 15h:** oito marcas com credencial aceita pela Meta,
`facebook_publicar = on`, `node scripts/diag-facebook.mjs` com **8 prontas, 0
com problema**, zero posts `failed` no banco, 825 rascunhos e 60 arquivados.

**O primeiro post nas duas redes sai no ciclo de 21/12, as 12h UTC.** O
autopilot de hoje rodou as 12h UTC, antes de o Facebook ser ligado; disparar
outro ciclo a mao publicaria um post extra por marca, que e conteudo nao
planejado, entao ficou para o horario normal.

## Revisao de 21/12/2026: tres pendencias nao existiam

Esta lista foi refeita depois de abrir as telas, em vez de deduzir pelo que o
banco e a API devolviam. Tres itens que estavam marcados como bloqueio ja
estavam resolvidos ha meses:

| Item | Como estava aqui | O que a tela mostra |
|---|---|---|
| Verificacao de negocio Meta | "fazer primeiro, sem ela nada anda" | **Verificada desde 23/06/2026** |
| Metodo de pagamento | "precisa cadastrar" | **Cartao final 8925 e R$ 260,09 de saldo** |
| Medicao nos sites | "nao ha evidencia de nenhum pixel" | **8 conjuntos de dados; `usetokia` medindo hoje** |

A licao vale mais que os tres itens: **o diagnostico anterior leu sintoma e
concluiu causa.** O aviso de "verificacao necessaria" em duas permissoes foi
lido como "a empresa nao esta verificada", quando se referia a outra coisa. Vale
abrir a tela antes de escrever que algo falta.

### Fechado em 21/12

- **LinkedIn**: formulario da Community Management API enviado (ver A5).
- **Cidade**: `assinaagora` e `itbooster` corrigidas para Brasilia, decisao do
  Inael. As oito marcas agora batem com a sede registrada.

### A fazer

1. **Responder a verificacao da Microsoft Vetting Services** no email
   comercial. E o unico passo do LinkedIn que sobrou, e sem ele o pedido morre.
2. **Autorizar o primeiro real de midia paga** (secao 6). Nao ha mais bloqueio
   tecnico: tem cartao, tem saldo, tem pixel. O que falta e a decisao de gastar
   e a pagina de destino.
3. **Instalar o pixel nos sites das outras marcas.** Conferido: so a
   `usetokia` mede (238 eventos em 28 dias). Isso e trabalho nos repos dos
   sites, nao neste. Enquanto nao for feito, so a `usetokia` tem condicao de
   receber midia paga com aprendizado.
4. **Video (P7)** — precisa de credito, e a Higgsfield segue em 7,84.
5. **Papel do calendario (P2)** — decisao de produto: 20 horarios configurados e
   ociosos.
6. Resto da divida tecnica (P8), que e cosmetica.
