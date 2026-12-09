# Tarefas: publicação ponta a ponta

Ordem pensada para que cada bloco deixe o sistema utilizável, e não para
terminar tudo antes de ver resultado. O bloco 1 sozinho já para o gasto de
crédito à toa.

## Bloco 1 — Parar o gasto (R2)

- [x] **1.1** `src/server/publicavel.ts`: `marcaPublicavel(brandId)` devolve
      `{ ok, faltando: string[] }` conferindo credencial no banco, validade do
      token e existência de horário. Função pura sobre dados já carregados,
      com teste.
- [x] **1.2** Travar a geração automática: autopilot, cron de plano e fila de
      agentes consultam `marcaPublicavel` antes de gastar. Bloqueio registra o
      motivo.
- [x] **1.3** Geração manual avisa mas não impede (R2.4).
- [x] **1.4** Primeiros Passos mostra as marcas bloqueadas e o que falta.
- [x] **1.5** Teste: marca sem horário não gera; marca completa gera.

> **Bloco 1 entregue em 08/12/2026.** Medido no banco logo depois: as 8 marcas
> ativas ficaram travadas, inclusive a `itbooster`, que tem credencial por
> variável de ambiente mas nenhum horário. Como `automacao_ativa` estava `on`,
> o cron das 11h vinha gerando pauta para as 8 todo dia; é a origem dos 43
> rascunhos. A trava zera esse gasto até alguém conectar e dar horário.

## Bloco 2 — Credenciais no banco (R1)

- [x] **2.1** ~~Migration: colunas de validação~~ **Não é preciso.** Revisando
      as entregas do Nilton em 08/12/2026 descobri que `ig_token_expira_em` já
      existe desde a migration 0009, e `src/server/token.ts` já renova os
      tokens no cron de manutenção. Era duplicação: `publicavel.ts` passa a ler
      essa coluna em vez de criar uma paralela.
- [ ] **2.2** Leitura de credencial passa a preferir o banco; variável de
      ambiente vira fallback explícito e logado.
- [x] **2.3** Script único de migração das `META_ITBOOSTER_*` para o banco,
      rodado uma vez, com conferência antes de gravar.
      `scripts/migrar-credencial-ig.mjs`. Rodado em 08/12/2026 para a
      `itbooster`: a Meta confirmou `@itboosterglobal` (423 seguidores) antes da
      gravação. O arquivo baixado com `vercel env pull` foi apagado em seguida.
      A marca continua travada por falta de horário, não de credencial.
- [ ] **2.4** Varredura diária. **Em boa parte já existe**
      (`renovarTokensVencendo`, no cron de manutenção). Falta só marcar a marca
      como pendente quando a renovação falhar, para a trava do R2 entrar em
      vigor antes de a publicação quebrar.
      Um bug foi corrigido no caminho: o módulo pedia `META_APP_ID`, que não
      existe no Vercel, e a renovação sairia com `client_id` vazio.
- [ ] **2.5** Conferir que nenhum token aparece em tela, log ou erro (R1.4).

## Bloco 3 — Horários (R4)

- [ ] **3.1** Proposta de horários iniciais ao conectar a primeira rede.
- [ ] **3.2** Preencher os horários das 8 marcas. Trabalho de configuração,
      não de código.

## Bloco 4 — Estilo visual (R6)

- [ ] **4.1** Coluna `ativo` em `referencias_estilo` e seleção na tela.
- [ ] **4.2** `estiloDaMarca(brandId)` devolve o trecho de prompt da referência
      ativa, no mesmo lugar onde mora `contextoDaMarca`.
- [ ] **4.3** Ligar no gerador de imagem. **Este é o ponto que falta hoje:** a
      referência existe no banco e nunca chega ao gerador.
- [ ] **4.4** Avisar na marca quando não houver referência ativa (R6.3).
- [ ] **4.5** Mostrar no post qual referência foi usada.

## Bloco 5 — Rodízio de rostos (R5)

Depende da decisão D1 (qual sistema de personagem fica).

- [ ] **5.1** Resolver D1 e, se for o caso, migrar `personagens` para
      `influencers` e remover o antigo.
- [ ] **5.2** Marcar influencer como ativo para rodízio.
- [ ] **5.3** `proximoInfluencer(brandId)`: o que apareceu há mais tempo.
      Função testável.
- [ ] **5.4** Aplicar a proporção configurável na geração automática.
- [ ] **5.5** Mostrar o rosto escolhido no card do workflow.

## Bloco 6 — Limpeza (R7)

- [x] **6.1** Arquivar rascunhos em lote por data. `arquivarRascunhosAntesDe` e
      `contarRascunhosArquivaveis` em `posts.ts`, migration 0022 com o status
      `archived`, `arquivado_em` e `arquivado_por`. Rodado em 09/12/2026.
- [x] **6.2** Arquivado sai da contagem de atrasados. Veio de graca: toda
      consulta do app filtra `status = 'draft'`, entao trocar o status basta.

> **Bloco 6 entregue em 09/12/2026.** O numero que motivou o bloco estava
> errado: eu contei 823 rascunhos sem midia sem filtrar `deleted_at`, e 790
> deles ja estavam excluidos. Rascunho VIVO eram 42, coerente com os 43 do
> bloco 1. O arquivamento pegou 2 posts, nao centenas.
- [ ] **6.3** Recontar prazo quando o ciclo mudar.
- [ ] **6.4** Arquivar os 43 rascunhos antigos (decisão do Inael sobre a data
      de corte).

## Bloco 7 — Provar que fecha

- [ ] **7.1** Deixar uma marca publicando sozinha por sete dias.
- [ ] **7.2** Conferir no log de consumo que nenhuma geração rodou para marca
      bloqueada.
- [ ] **7.3** Registrar o resultado no fim da spec.

## Bloqueios conhecidos

- **Higgsfield sem saldo**: a geração de imagem está parada por falta de
  crédito, e a recarga é em cloud.higgsfield.ai, carteira separada do app web.
  Trava o bloco 4 na prática e o 5 inteiro.
- **App da Meta em modo desenvolvimento** e com aviso de que o Login for
  Business exige acesso avançado. Domínio e URI de redirecionamento já
  cadastrados em 08/12/2026. Pode travar o bloco 2 para marcas que não sejam a
  do Inael.
- **LinkedIn**: publicar depende de aprovação da Community Management API.


## Bloco 8 — Arte automatica (nasceu em 09/12/2026)

Nao estava na spec original porque a arte era clique humano. Entrou quando o
gestor automatico foi ligado: ele so publica rascunho COM midia, entao sem arte
automatica o gestor nunca teria o que publicar.

- [x] **8.1** `arte-orcamento.ts`: regra pura do limite, 10 testes. Teto por
      EXECUCAO (nao por marca) e piso de saldo que a automacao nao encosta.
      Desligada por padrao em `app_settings.arte_automatica`.
- [x] **8.2** `planMorning` gera a arte do lote que acabou de criar.
- [x] **8.3** `ResultadoImagem.gastou`: o credito e cobrado na geracao e a
      copia no R2 vem depois. Sem esse campo, falha pos-geracao nao era
      descontada do teto. Descoberto na pratica, custou 7 imagens perdidas.
- [ ] **8.4** Registrar o gasto de credito numa tabela, para o teto poder ser
      diario de verdade em vez de por execucao. Hoje duas execucoes no mesmo
      dia gastam o teto duas vezes.
- [ ] **8.5** Mostrar em Config os campos de teto e piso. Hoje so por SQL.

## Bloco 9 — O que o dia 09/12/2026 revelou

- [x] **9.1** Dono das tabelas `brand_pilares`, `influencer_fotos` e
      `post_jobs` corrigido de `postgres` para `ms_app`. Tres telas davam
      `permission denied` em producao.
- [x] **9.2** `scripts/migrate.mjs` reescrito: aplicava so a 0001.
- [x] **9.3** Pilares ligados ao `planMorning` por `distribuir`, que existia
      testada e nunca tinha sido chamada.
- [x] **9.4** Dossie da `itbooster` lido do site. O botao ja existia na tela e
      ninguem tinha clicado.
- [ ] **9.5** Colunas `ig_validado_em` e `ig_invalido`: `publicavel-db.ts` le
      as duas e nenhuma migration as cria. O `catch` cai no caminho degradado
      em toda chamada.
- [ ] **9.6** Conectar o Instagram das outras sete marcas. Configuracao.
