-- Fila de trabalho dos agentes por card.
--
-- Até aqui a etapa era só um rótulo: mover o card de Adaptação para Redação
-- trocava uma palavra na linha do post e mais nada acontecia. Quem olhava o
-- quadro via o card parado e não tinha como saber se um agente estava
-- trabalhando ou se o card simplesmente tinha sido esquecido ali.
--
-- Esta tabela é o que torna a pergunta respondível: ao entrar numa etapa que
-- tem agente, nasce um job pendente; o runner marca rodando, depois feito ou
-- falhou com o erro. A tela lê daqui, então o que ela mostra é o que de fato
-- aconteceu, e não um relógio animado por cima de nada.
--
-- Aditiva: nenhuma coluna ou tabela existente muda.

create table if not exists post_jobs (
  id bigserial primary key,
  post_id uuid not null references posts(id) on delete cascade,
  etapa text not null,
  agente text not null,
  estado text not null default 'pendente',
  erro text,
  tentativas int not null default 0,
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  terminado_em timestamptz
);

alter table post_jobs drop constraint if exists post_jobs_estado_check;
alter table post_jobs add constraint post_jobs_estado_check
  check (estado in ('pendente','rodando','feito','falhou'));

-- o runner busca os pendentes mais antigos primeiro
create index if not exists post_jobs_fila_idx on post_jobs (estado, criado_em);

-- a tela busca o job corrente de um card
create index if not exists post_jobs_post_idx on post_jobs (post_id, criado_em desc);

-- Um card não pode ter dois jobs abertos para a mesma etapa: se alguém devolve
-- e reaprova depressa, o segundo enfileiramento tem de ser ignorado em vez de
-- virar trabalho (e custo de LLM) em dobro.
create unique index if not exists post_jobs_aberto_unico_idx
  on post_jobs (post_id, etapa)
  where estado in ('pendente','rodando');
