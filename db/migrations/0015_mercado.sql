-- Análise de concorrência por marca.
--
-- Guardar o resultado inteiro em jsonb, e não em colunas, é de propósito: o
-- formato do relatório ainda vai mudar (hoje são 5 nacionais + 5 locais, amanhã
-- pode ter preço ou share) e cada versão fica legível do jeito que foi escrita,
-- sem migração a cada ajuste de prompt.

alter table brands add column if not exists cidade text;

create table if not exists analises_mercado (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references brands(id) on delete cascade,
  -- quem assina: o nome e o cargo do funcionário que entregou a análise
  assinado_por text not null,
  cargo text not null,
  modelo text,
  cidade text,
  dados jsonb not null,
  created_at timestamptz not null default now()
);

-- a tela sempre quer a mais recente de uma marca
create index if not exists analises_mercado_marca_idx on analises_mercado (brand_id, created_at desc);
