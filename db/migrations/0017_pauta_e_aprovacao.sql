-- A pauta e a defesa dela, no proprio post.
--
-- O analista já escrevia título e ângulo, mas isso morria na sugestão: ao
-- virar rascunho sobrava só a legenda. No quadro, o card aparecia com uma foto
-- e nada que dissesse qual é o assunto nem por que ele foi escolhido, que é
-- justamente o que o gerente precisa ler para aprovar ou devolver.

alter table posts add column if not exists assunto text;
alter table posts add column if not exists justificativa text;

-- Quem bateu o martelo. Fica no post (e não só no log de etapas) porque o card
-- precisa mostrar o selo sem ter de varrer o histórico a cada render.
--
-- aprovado_por e aprovado_em existem desde a 0001 e nunca foram escritos nem
-- lidos por ninguém: nasceram mortos. Os `if not exists` abaixo são para bancos
-- que já os tinham; o que muda de verdade é que agora alguém os preenche.
alter table posts add column if not exists aprovado_por text;
alter table posts add column if not exists aprovado_em timestamptz;
-- 'manual' = uma pessoa clicou; 'gestor' = o piloto automático liberou
alter table posts add column if not exists aprovacao_tipo text;

-- a sugestão também guarda a defesa, para o texto não se perder no caminho
alter table suggestions add column if not exists justificativa text;
