-- A Pagina do Facebook de cada marca, para o post sair nas duas redes.
--
-- Por que a coluna existe, se o id ja podia ser descoberto: o token que a
-- marca guarda em `ig_token` e um token de PAGINA, entao `GET /me` com ele
-- ja devolve a Pagina. Medido em 20/12/2026: as oito marcas responderam a
-- propria Pagina, com categoria e tudo.
--
-- Descobrir na hora da publicacao seria uma chamada a mais no caminho mais
-- critico do sistema, e uma forma nova de um post falhar. Guardar o id torna
-- a publicacao no Facebook uma chamada so, e deixa o `/me` como reserva para
-- a marca que ainda nao tiver a coluna preenchida.
--
-- Fica anulavel de proposito: marca sem Pagina continua publicando so no
-- Instagram, que e o comportamento de hoje.

alter table brands add column if not exists fb_page_id text;

comment on column brands.fb_page_id is
  'id da Pagina do Facebook ligada a esta marca; null publica so no Instagram';
