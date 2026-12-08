-- A ficha visual do influencer e as fotos do local da empresa.
--
-- Duas coisas que faltavam para o UGC parar de ser genérico:
--
-- 1. O influencer tinha UMA foto. Com uma foto só, cada peça gerada devolve um
--    rosto um pouco diferente, e a "mesma pessoa" deixa de ser reconhecível
--    entre um post e outro, que é o ponto inteiro de ter um personagem fixo.
--    Os oito ângulos vêm da migration 0010 (personagem_fotos), que já tinha
--    acertado o vocabulário; aqui ele é reaproveitado em vez de reinventado.
--
-- 2. Não havia onde guardar o lugar. A pessoa aparecia num ambiente inventado
--    pelo gerador, nunca no escritório real da empresa. Com a foto do local,
--    o influencer é posto no ambiente de verdade.
--
-- `referencias_estilo` ganha `tipo` em vez de nascer uma tabela nova: as duas
-- são imagem de referência da marca, sobem pelo mesmo caminho e aparecem na
-- mesma tela. O que muda é o uso no prompt, e isso o `tipo` já diz.
--
-- Aditiva: nada existente é removido. As tabelas `personagens` e
-- `personagem_fotos` continuam de pé (estão vazias) até a decisão de
-- aposentá-las ser tomada.

alter table referencias_estilo add column if not exists tipo text not null default 'estilo';
alter table referencias_estilo drop constraint if exists referencias_estilo_tipo_check;
alter table referencias_estilo add constraint referencias_estilo_tipo_check
  check (tipo in ('estilo','local'));

-- "recepção", "sala de reunião", "fachada": sem isso toda foto de local é
-- igual para quem monta o prompt, e o agente não sabe qual ambiente pedir
alter table referencias_estilo add column if not exists legenda text;

-- só as ativas entram no prompt; desligar é melhor que apagar, porque a foto
-- volta a servir depois sem precisar subir de novo
alter table referencias_estilo add column if not exists ativo boolean not null default true;

create index if not exists referencias_estilo_tipo_idx
  on referencias_estilo (brand_id, tipo, ordem);

-- A ficha de ângulos do influencer. Mesmo conjunto da 0010.
create table if not exists influencer_fotos (
  influencer_id uuid not null references influencers(id) on delete cascade,
  angulo text not null check (angulo in (
    'rosto_frente','rosto_perfil_esq','rosto_perfil_dir','rosto_diagonal',
    'corpo_frente','corpo_lateral_esq','corpo_lateral_dir','corpo_costas'
  )),
  url text not null,
  updated_at timestamptz not null default now(),
  primary key (influencer_id, angulo)
);

-- Pessoa real ou personagem gerado. Muda o que se pode fazer com a imagem, e
-- quem olha a ficha precisa saber sem perguntar.
alter table influencers add column if not exists real boolean not null default false;
