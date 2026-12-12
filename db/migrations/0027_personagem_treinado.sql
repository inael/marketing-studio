-- O personagem treinado, e não só a descrição dele.
--
-- O influencer tinha `aparencia`: um parágrafo de texto que entrava no prompt.
-- Funciona para "uma mulher de 30 anos, cabelo curto", mas não entrega a mesma
-- pessoa duas vezes — o modelo lê a mesma descrição e desenha outro rosto. Num
-- story de seis cenas isso é fatal: a protagonista muda de cara no meio.
--
-- A Higgsfield resolve isso com Soul: um modelo treinado em 5 a 20 fotos da
-- mesma pessoa, que devolve sempre aquele rosto. Os personagens da casa já
-- existem lá (Tarsila, Karla, Tata). O que faltava era o app saber o id deles,
-- para pedir a geração COM a identidade em vez de com um texto que a descreve.
--
-- `soul_id` é o endereço desse personagem treinado. `soul_tipo` guarda qual
-- família de Soul ele é, porque isso decide com quais modelos ele pode ser
-- usado (soul_2 só gera em Soul V2 e Soul Cinema).
--
-- `foto_externa` marca o retrato que ainda aponta para a origem, fora do R2.
-- A URL de origem pode morrer: foi assim que as fotos das marcas se perderam
-- antes. O importador copia para o R2 e limpa esta marca; enquanto ela estiver
-- de pé, a tela sabe que aquele retrato é emprestado.

alter table influencers add column if not exists soul_id text;
alter table influencers add column if not exists soul_tipo text;
alter table influencers add column if not exists foto_externa boolean not null default false;

-- Um personagem treinado não pode ser cadastrado duas vezes: a importação roda
-- de novo toda vez que alguém treina um rosto novo, e sem isto a segunda rodada
-- duplicaria os que já estavam lá.
create unique index if not exists influencers_soul_idx on influencers (soul_id)
  where soul_id is not null;
