-- O storyboard deixa de ser uma tela de passagem e passa a ser parte do card.
--
-- Antes, montar um storyboard era um formulário avulso: a pessoa escrevia a
-- ideia, gerava as cenas, gerava o vídeo e o resultado entrava no sistema como
-- um post qualquer com um vídeo dentro. O roteiro e as cenas não ficavam em
-- lugar nenhum. Então não havia como aprovar o roteiro antes de gastar geração
-- de vídeo, nem como devolver "a cena 3 está errada" — só dava para refazer o
-- trabalho inteiro de fora.
--
-- Agora as cenas são do post. É isso que permite ao card de stories ter as
-- etapas que a produção de vídeo tem de verdade: Roteiro escreve as cenas,
-- Storyboard desenha cada uma em imagem, e a aprovação olha os quadros antes
-- de autorizar o vídeo. O storyboard é a prova.
--
-- Uma linha por cena, com a ordem explícita: `ordem` e não a sequência do id,
-- porque reordenar cenas é a primeira coisa que se faz ao montar um roteiro.
--
-- `aceita` é por cena, não do storyboard inteiro: numa sequência de seis, o
-- normal é cinco estarem boas e uma precisar de outro enquadramento.

create table if not exists post_cena (
  id bigserial primary key,
  post_id uuid not null references posts(id) on delete cascade,
  ordem int not null,
  titulo text not null default '',
  -- o que se vê: vira o prompt da imagem e depois do vídeo
  cena text not null default '',
  -- o que se ouve: narração ou fala, e é daqui que sai a locução
  narracao text not null default '',
  -- o que a câmera faz: sem isto o vídeo sai com plano fixo em tudo
  movimento text not null default '',
  -- o quadro desenhado desta cena (storyboard) e o vídeo dela (geração)
  frame_url text,
  video_url text,
  segundos int,
  aceita boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- a tela lê as cenas de um card na ordem, sempre
create unique index if not exists post_cena_ordem_idx on post_cena (post_id, ordem);

-- Duração alvo do vídeo, que é decisão de roteiro e não de cena: 15s de story
-- e 30s de reel se escrevem diferente, e o roteirista precisa saber disso antes
-- de quebrar a ideia em cenas.
alter table posts add column if not exists duracao_alvo int;
