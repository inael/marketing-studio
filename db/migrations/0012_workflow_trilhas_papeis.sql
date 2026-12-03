-- Operação com agentes e supervisão humana (docs/fluxo-workflow.md).
-- 1) Trilha do post: orgânico (redes sociais) ou pago (tráfego).
-- 2) Novas etapas de revisão de marca (agente Revisor, 3) antes de cada aprovação.
-- 3) Novos papéis de supervisão: conteúdo (2, 4, 6), mídia paga (7, 9) e criativo (5, 8).
-- Aditiva: não remove papéis nem etapas já usados.

alter table posts add column if not exists trilha text not null default 'organico';
alter table posts drop constraint if exists posts_trilha_check;
alter table posts add constraint posts_trilha_check check (trilha in ('organico','pago'));
create index if not exists posts_brand_trilha_idx on posts (brand_id, trilha);

alter table posts drop constraint if exists posts_etapa_check;
alter table posts add constraint posts_etapa_check check (etapa in (
  'entrada','adaptacao','redacao','revisao_copy','aprovacao_copy',
  'design','revisao_arte','aprovacao_arte','pronta'
));

alter table brand_members drop constraint if exists brand_members_role_check;
alter table brand_members add constraint brand_members_role_check check (role in (
  'gestor','analista','supervisor_conteudo','supervisor_midia','supervisor_criativo'
));
