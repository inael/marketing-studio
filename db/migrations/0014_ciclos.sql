-- Ciclos avulsos: quando alguém aperta "iniciar agora" fora dos horários fixos.
--
-- Os ciclos agendados (08:00, 14:00...) são derivados da configuração e não
-- precisam de linha nenhuma: são sempre os mesmos todo dia. O que precisa de
-- registro é o ciclo que nasce de um clique, porque ele só existe naquele
-- instante e tem de sobreviver a um F5 e ser visto por quem mais estiver na tela.

create table if not exists ciclos (
  id uuid primary key default gen_random_uuid(),
  inicio timestamptz not null,
  fim timestamptz not null,
  -- quantos posts este ciclo quer colocar no ar; null = usa o padrão da config
  posts_alvo int,
  criado_por text,
  motivo text,
  cancelado_em timestamptz,
  created_at timestamptz not null default now()
);

-- a busca é sempre "tem ciclo manual valendo agora?": janela que cerca o instante
create index if not exists ciclos_janela_idx on ciclos (inicio, fim) where cancelado_em is null;
