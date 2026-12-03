-- Workflow por etapa (fluxo de conteúdo): cada post em rascunho tem uma etapa.
-- Etapas: entrada -> adaptacao -> redacao -> aprovacao_copy -> design -> aprovacao_arte -> pronta.
-- O status de publicação (draft/approved/scheduled/published/failed) continua o mesmo; a etapa é só do rascunho.
-- Aditiva: não muda nem remove nada que o app atual usa.

alter table posts add column if not exists etapa text not null default 'entrada';
alter table posts drop constraint if exists posts_etapa_check;
alter table posts add constraint posts_etapa_check check (etapa in (
  'entrada','adaptacao','redacao','aprovacao_copy','design','aprovacao_arte','pronta'
));
alter table posts add column if not exists etapa_motivo text;
create index if not exists posts_brand_etapa_idx on posts (brand_id, etapa);

-- histórico das mudanças de etapa (quem moveu, de onde para onde, motivo da devolução)
create table if not exists post_etapa_log (
  id bigserial primary key,
  post_id uuid not null references posts(id) on delete cascade,
  de text not null,
  para text not null,
  quem text,
  motivo text,
  created_at timestamptz not null default now()
);
create index if not exists post_etapa_log_post_idx on post_etapa_log (post_id, created_at);
