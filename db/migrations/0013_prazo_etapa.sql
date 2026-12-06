-- Prazo por etapa (contagem regressiva no quadro de workflow).
-- Para saber quanto tempo falta numa etapa é preciso saber desde QUANDO a demanda
-- está nela. `updated_at` não serve: qualquer edição de legenda o empurra para
-- frente e a demanda parece nova, escondendo justamente o que travou.
-- Aditiva: não muda nem remove nada que o app já usa.

alter table posts add column if not exists etapa_desde timestamptz;

-- Backfill em duas partes, porque o prazo mede a OPERAÇÃO, não a idade do post.
--
-- 1) Quem já andou pelo workflow tem histórico: vale a última movimentação.
update posts p set etapa_desde = (
  select max(l.created_at) from post_etapa_log l where l.post_id = p.id
) where p.etapa_desde is null
  and exists (select 1 from post_etapa_log l where l.post_id = p.id);

-- 2) Quem nunca se moveu entra no fluxo AGORA. Usar created_at aqui parece
-- mais honesto e não é: os rascunhos existentes são de setembro, então o
-- quadro nasceria inteiro vermelho, com 2.700h de atraso em todo card. Um
-- painel que abre todo em alerta não distingue nada e ensina a ignorar a cor.
-- O relógio começa quando a operação começa.
update posts set etapa_desde = now() where etapa_desde is null;

alter table posts alter column etapa_desde set default now();

create index if not exists posts_etapa_desde_idx on posts (etapa, etapa_desde)
  where deleted_at is null;
