-- Influenciadores virtuais: personagens que aparecem nas peças de UGC.
--
-- O que faz um personagem funcionar em UGC é ele ser SEMPRE a mesma pessoa.
-- Como a geração é por texto, a identidade visual mora em `aparencia`: um
-- bloco fixo e detalhado (rosto, cabelo, pele, corpo, roupa típica) que entra
-- em todo prompt. Guardar isso num campo, e não no prompt de cada post, é o
-- que impede o rosto de mudar de uma publicação para outra.

create table if not exists influencers (
  id uuid primary key default gen_random_uuid(),
  -- null = disponível para todas as marcas
  brand_id uuid references brands(id) on delete cascade,
  nome text not null,
  arroba text,
  genero text,
  idade int,
  cidade text,
  nicho text,
  bio text,
  -- o bloco de aparência que vai em todo prompt de imagem
  aparencia text not null default '',
  -- como ela fala em vídeo: ritmo, gírias, sotaque
  voz text,
  -- retrato de referência gerado, no nosso R2
  foto_url text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists influencers_marca_idx on influencers (brand_id) where ativo;

-- qual personagem aparece no post; null = peça sem personagem
alter table posts add column if not exists influencer_id uuid references influencers(id) on delete set null;
