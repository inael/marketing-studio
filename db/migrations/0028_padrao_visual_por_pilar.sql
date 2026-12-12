-- O padrão visual de cada TIPO de post, e não da marca inteira.
--
-- As referências de estilo eram uma pasta só por marca: de cinco a dez imagens
-- que diziam "é assim que esta marca se parece". Serve para o tom geral, mas
-- não para o que a operação pede de verdade, porque os tipos de post não se
-- parecem entre si:
--
--   Notícia precisa de manchete legível, fonte à vista, cara de jornal.
--   Serviço precisa do produto em foco e espaço para o texto explicar.
--   Prova precisa do número grande, ou do rosto de quem deu o depoimento.
--   Bastidor precisa parecer foto de celular, não publicidade.
--
-- Jogando as dez imagens no mesmo saco, o gerador recebia um estilo médio de
-- todos os tipos e devolvia peças que não eram nenhum deles direito.
--
-- `pilar` nulo é o que já existia: o padrão da marca, que vale quando o tipo
-- não tem um próprio. Preenchido, vale só para aquele tipo. Então quem já tem
-- as referências de estilo continua com elas funcionando, e quem quiser
-- apertar um tipo específico aperta só ele.
--
-- `nota` é o que a imagem está ali para ensinar. Uma referência sozinha é
-- ambígua: a mesma foto pode estar na pasta pela moldura, pela paleta ou pelo
-- enquadramento, e o gerador não adivinha qual. A nota entra no prompt; a
-- imagem fica para a pessoa conferir se o resultado respeitou.
--
-- `fonte_url` é o endereço do post de onde a referência saiu. Serve para voltar
-- ao original e ver o que a captura perdeu (o carrossel inteiro, a legenda, o
-- desempenho).

alter table referencias_estilo add column if not exists pilar text;
alter table referencias_estilo add column if not exists nota text;
alter table referencias_estilo add column if not exists fonte_url text;

-- a tela lê as referências de um pilar; sem índice isso varre a tabela da marca
create index if not exists referencias_estilo_pilar_idx
  on referencias_estilo (brand_id, pilar, ordem);
