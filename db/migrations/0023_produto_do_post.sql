-- De qual produto da casa este post falou.
--
-- Só o pilar de portfólio preenche. Serve ao rodízio: a execução de amanhã
-- precisa saber quem já apareceu para escolher quem está calado há mais tempo.
--
-- Coluna própria, e não a reutilização de `assunto`, porque `assunto` é o
-- título que aparece no card para uma pessoa ler. Guardar um slug ali faria
-- o card exibir "usetokia" no lugar do título, e misturaria dois significados
-- numa coluna só: a primeira consulta errada viria desse atalho.

alter table posts add column if not exists produto_slug text;

create index if not exists posts_produto_rodizio_idx
  on posts (brand_id, produto_slug, created_at desc)
  where produto_slug is not null and deleted_at is null;
