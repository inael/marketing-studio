-- O dossiê da marca: o que a empresa é, lido do próprio site.
--
-- Até aqui o site da marca servia só ao mapa de concorrência. Os agentes
-- escreviam legenda e pediam imagem sabendo apenas o nome, a cor e um tom de
-- voz em duas palavras, e o resultado era genérico porque a informação era
-- genérica. Quem sabe o que a empresa vende escreve diferente de quem não
-- sabe.
--
-- `descricao` é o texto que entra no prompt dos agentes. O `dossie` guarda o
-- mesmo estudo em partes (oferta, público, diferenciais, o que evitar), que é
-- o que permite mostrar na tela e deixar a pessoa corrigir ponto a ponto em
-- vez de reescrever um parágrafo inteiro.
--
-- Aditiva: nenhuma coluna existente muda.

alter table brands add column if not exists descricao text;
alter table brands add column if not exists dossie jsonb;
alter table brands add column if not exists dossie_em timestamptz;
alter table brands add column if not exists dossie_fonte text;
