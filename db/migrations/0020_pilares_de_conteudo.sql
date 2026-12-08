-- Pilares de conteúdo por marca (spec .specs/features/pilares-de-conteudo).
--
-- Até aqui a pauta nascia de duas fontes na proporção 2 para 1, escrita no
-- código do planMorning. A marca não tinha como dizer "quero falar mais dos
-- meus serviços e menos de notícia", e nada garantia variedade: oito pautas de
-- notícia seguidas eram um resultado possível que ninguém percebia.
--
-- `tipo` é o que separa os dois comportamentos: pilar fixo tira o assunto do
-- que já sabemos da empresa e funciona em qualquer dia; pilar dinâmico depende
-- de achar sinal lá fora.
--
-- `peso` é proporção, não cota. Peso 2 recebe o dobro de vagas de um peso 1.
--
-- Aditiva: nenhuma tabela ou coluna existente muda.

create table if not exists brand_pilares (
  id bigserial primary key,
  brand_id uuid not null references brands(id) on delete cascade,
  chave text not null,
  nome text not null,
  tipo text not null default 'fixo',
  peso int not null default 1,
  descricao text,
  ativo boolean not null default true,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);

alter table brand_pilares drop constraint if exists brand_pilares_tipo_check;
alter table brand_pilares add constraint brand_pilares_tipo_check
  check (tipo in ('fixo','dinamico'));

alter table brand_pilares drop constraint if exists brand_pilares_peso_check;
alter table brand_pilares add constraint brand_pilares_peso_check
  check (peso >= 0 and peso <= 10);

-- a mesma marca não tem dois pilares com a mesma chave
create unique index if not exists brand_pilares_chave_idx
  on brand_pilares (brand_id, chave);

create index if not exists brand_pilares_marca_idx
  on brand_pilares (brand_id, ordem);

-- De qual pilar o post nasceu. Null nos 43 rascunhos antigos, que vieram de
-- antes de existir pilar: deixar null é mais honesto que carimbar um pilar
-- que ninguém escolheu.
alter table posts add column if not exists pilar text;
create index if not exists posts_pilar_idx on posts (brand_id, pilar);
