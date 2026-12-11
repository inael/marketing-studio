-- O que cada etapa produziu, e não só que ela aconteceu.
--
-- O post_etapa_log registrava de/para/quem/motivo: dava para saber que o card
-- andou, nunca o que mudou nele. No quadro isso aparecia como um card sendo
-- arrastado de coluna em coluna sem nada visível acontecendo, e quem olhava
-- não tinha como responder "a Redação escreveu o quê?".
--
-- Cada linha passa a guardar o estado do post no instante em que ele SAIU da
-- etapa, que é exatamente o resultado do trabalho feito ali. Comparando uma
-- linha com a anterior sai o que aquela etapa acrescentou: a legenda que
-- nasceu, a arte que apareceu, o texto que foi reescrito.
--
-- Snapshot, e não referência: a legenda é copiada, não apontada. Se o texto
-- for reescrito depois, o histórico continua mostrando o que de fato saiu
-- daquela etapa, que é o ponto de ter histórico.
--
-- Linhas antigas ficam com tudo nulo e a tela diz "sem registro do conteúdo",
-- em vez de inventar que a etapa não produziu nada.

alter table post_etapa_log add column if not exists assunto text;
alter table post_etapa_log add column if not exists legenda text;
alter table post_etapa_log add column if not exists imagem text;
alter table post_etapa_log add column if not exists imagem_prompt text;
