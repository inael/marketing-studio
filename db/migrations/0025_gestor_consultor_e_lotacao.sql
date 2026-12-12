-- O gestor por IA como consultor, e o time com lugar marcado.
--
-- Duas mudanças que resolvem o mesmo incômodo: o quadro tinha um robô anônimo
-- de dois estados (ligado/desligado) e um escritório onde ninguém sabia quem
-- senta onde.
--
-- 1) post_parecer: a análise do gestor sobre um card, escrita e guardada em vez
--    de executada. O modo automático decide sozinho; o modo consultor escreve o
--    que faria e POR QUE, e espera alguém aceitar ou recusar. É a diferença
--    entre uma automação que você obedece e um parecer que você julga.
--
--    Guarda a recomendação (que ação ele tomaria), o texto do parecer, o risco
--    que ele vê e a confiança. E guarda o destino: aceito, recusado, ou ainda
--    em aberto. Sem esse destino não haveria como mostrar "você já decidiu
--    isto" nem como medir se o gestor acerta.
--
--    O parecer é amarrado à ETAPA em que foi escrito: um parecer da Redação não
--    vale depois que o card chegou no Design, porque o que ele analisou mudou.
--
-- 2) personas.departamentos: onde cada pessoa trabalha, de verdade.
--    A lotação do escritório era deduzida do papel no código — gestor ia para
--    Supervisão, analista ia para Pauta e Criação, e Publicação ficava "sala
--    vazia" para sempre. Dedução não é configuração: não dava para dizer que
--    o Bruno cuida da Pauta e a Carla da Criação.
--
-- 3) personas.titulo: o cargo escrito ("Gestora editorial", "Redatora"), que é
--    o que faz o quadro falar de gente em vez de falar de papel técnico.
--
-- Aditiva: nenhuma coluna existente muda de tipo nem perde dado.

alter table personas add column if not exists departamentos text[] not null default '{}';
alter table personas add column if not exists titulo text;

-- Lotação inicial igual à dedução que o código fazia, para a tela não nascer
-- vazia depois da migração. Daqui em diante quem manda é a configuração.
update personas set departamentos = array['supervisao']
  where papel = 'gestor' and departamentos = '{}';
update personas set departamentos = array['pauta','criacao']
  where papel = 'analista' and departamentos = '{}';

create table if not exists post_parecer (
  id bigserial primary key,
  post_id uuid not null references posts(id) on delete cascade,
  etapa text not null,
  -- o que o gestor faria se dependesse dele
  acao text not null,
  -- o parecer em si: o que ele viu e por que recomenda isso
  parecer text not null,
  -- o que pode dar errado se a recomendação for seguida; pode não haver
  risco text,
  confianca int,
  -- quem assinou: o nome da persona gestora no instante do parecer, não uma
  -- referência. Se a pessoa mudar de nome depois, o parecer antigo continua
  -- dizendo quem o escreveu.
  autor text not null,
  modelo text,
  -- null = em aberto, esperando alguém julgar
  decidido text,
  decidido_por text,
  decidido_em timestamptz,
  motivo text,
  created_at timestamptz not null default now()
);

alter table post_parecer drop constraint if exists post_parecer_acao_check;
alter table post_parecer add constraint post_parecer_acao_check
  check (acao in ('aprovar','avancar','devolver','esperar'));

alter table post_parecer drop constraint if exists post_parecer_decidido_check;
alter table post_parecer add constraint post_parecer_decidido_check
  check (decidido is null or decidido in ('aceito','recusado'));

-- a tela busca o parecer corrente de cada card do quadro
create index if not exists post_parecer_post_idx on post_parecer (post_id, created_at desc);

-- Um card não pode acumular dois pareceres em aberto para a mesma etapa: a
-- varredura roda a cada 15 minutos e, sem isto, um card parado por uma hora
-- juntaria quatro pareceres iguais e quatro cobranças de LLM.
create unique index if not exists post_parecer_aberto_idx
  on post_parecer (post_id, etapa) where decidido is null;
