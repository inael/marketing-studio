-- As duas colunas que o código lia sem que elas existissem.
--
-- `publicavel-db.ts` seleciona `ig_validado_em` e `ig_invalido` desde que a
-- trava de produção foi escrita, e nenhuma das 28 migrations anteriores as
-- criou. O arquivo tem um `catch` que, ao ver a consulta falhar, refaz a
-- leitura com `null` e `false` no lugar das colunas. O efeito é que o caminho
-- degradado, pensado para o intervalo entre o deploy do código e o da
-- migration, virou o único caminho que roda, em toda chamada, desde sempre.
--
-- Isso não é inofensivo. O `catch` não distingue "a coluna não existe" de
-- "o banco caiu no meio da consulta" ou "a marca perdeu permissão na tabela":
-- qualquer erro vira a resposta otimista de que nenhuma credencial foi
-- recusada. Em 09/12 só a itbooster publicava e o estrago seria de uma marca;
-- hoje são cinco.
--
-- `ig_validado_em` é quando a credencial foi conferida pela última vez CONTRA
-- A REDE, e não quando alguém a digitou. Nulo quer dizer "nunca conferida", e
-- `publicavel.ts` deixa passar de propósito: ausência de conferência é
-- ausência de informação, não culpa. O que reprova é `ig_invalido`, que só
-- fica verdadeiro quando a Meta recusou o token de verdade.

alter table brands add column if not exists ig_validado_em timestamptz;
alter table brands add column if not exists ig_invalido boolean not null default false;

-- A varredura e os crons perguntam "quais marcas estão com credencial
-- recusada?". São poucas linhas hoje, mas o índice parcial custa quase nada e
-- a pergunta é feita a cada ciclo.
create index if not exists brands_ig_invalido_idx on brands (ig_invalido)
  where ig_invalido;
