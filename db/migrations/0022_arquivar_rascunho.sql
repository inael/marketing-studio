-- Bloco 6.1: arquivar rascunho em lote por data.
--
-- Em 09/12/2026 o banco tinha 834 posts, dos quais 823 eram rascunho sem
-- midia, a maioria gerada em setembro por um cron que rodava para 8 marcas sem
-- canal para publicar. Esse monte polui a fila, a contagem de atrasados e
-- qualquer automacao de arte que venha depois.
--
-- Arquivar e um ESTADO, nao uma exclusao: 'archived' entra no check de status e
-- a linha fica inteira, com legenda e pauta. Como todas as contagens do app
-- filtram por status = 'draft', o arquivado sai delas sozinho, e o bloco 6.2
-- vem de graca.
--
-- deleted_at continua sendo outra coisa: exclusao reversivel feita por pessoa.

alter table posts drop constraint if exists posts_status_check;
alter table posts add constraint posts_status_check
  check (status in ('draft','approved','scheduled','published','failed','archived'));

-- quem arquivou e quando, para a tela poder explicar o desaparecimento
alter table posts add column if not exists arquivado_em timestamptz;
alter table posts add column if not exists arquivado_por text;

create index if not exists posts_status_arquivado_idx on posts (status) where status = 'archived';
