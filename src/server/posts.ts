import { sql } from "./db";

export type PostStatus = "draft" | "approved" | "scheduled" | "published" | "failed";

export type Post = {
  id: string;
  brand_id: string;
  tipo: "carousel" | "image" | "reel" | "story";
  formato: string;
  legenda: string;
  hashtags: string[];
  media: string[];
  scheduled_at: string | null;
  status: PostStatus;
  external_url: string | null;
  origem: "manual" | "auto";
  analista: string | null;
  fonte_tipo: string | null;
  fonte_url: string | null;
  fonte_label: string | null;
  imagem_prompt: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  erro: string | null;
  influencer_id?: string | null;
  // B17: a pauta e a defesa dela, para o gerente decidir sem abrir o post
  assunto?: string | null;
  justificativa?: string | null;
  aprovado_por?: string | null;
  aprovado_em?: string | null;
  aprovacao_tipo?: string | null;
  // B11/B16/B10: colunas novas (opcionais: antes da migracao podem nao existir)
  attempts?: number;
  next_attempt_at?: string | null;
  locked_until?: string | null;
  last_error?: string | null;
  error_kind?: string | null;
  status_changed_at?: string | null;
  timezone_marca?: string | null;
};

export async function getPost(id: string): Promise<Post | null> {
  const [p] = await sql<Post[]>`select * from posts where id=${id}`;
  return p ?? null;
}

export async function listPosts(brandId?: string): Promise<Post[]> {
  return brandId
    ? sql<Post[]>`select * from posts where brand_id=${brandId} and deleted_at is null order by created_at desc`
    : sql<Post[]>`select * from posts where deleted_at is null order by created_at desc`;
}

/** exclusão reversível (mantém a linha pra contabilizar "excluídos"). */
export async function softDeletePost(id: string): Promise<void> {
  await sql`update posts set deleted_at = now(), updated_at = now() where id = ${id}`;
}

export type Analytics = {
  deleted: number;
  ranking: { analista: string; total: number; publicados: number }[];
};

/** ranking de posts por funcionário (analista) + quantos posts foram excluídos. */
export async function postsAnalytics(): Promise<Analytics> {
  const [{ deleted } = { deleted: 0 }] = await sql<{ deleted: number }[]>`
    select count(*)::int as deleted from posts where deleted_at is not null`;
  const ranking = await sql<{ analista: string; total: number; publicados: number }[]>`
    select
      coalesce(analista, 'sem autor') as analista,
      count(*)::int as total,
      count(*) filter (where status = 'published')::int as publicados
    from posts
    where deleted_at is null and analista is not null
    group by 1
    order by total desc`;
  return { deleted, ranking };
}

export async function createPost(i: {
  brand_id: string;
  tipo: Post["tipo"];
  formato: string;
  legenda: string;
  hashtags: string[];
  media: string[];
  scheduled_at?: string | null;
  status?: PostStatus;
  origem?: Post["origem"];
  analista?: string | null;
  fonte_tipo?: string | null;
  fonte_url?: string | null;
  fonte_label?: string | null;
  imagem_prompt?: string | null;
  idempotency_key?: string | null;
  influencer_id?: string | null;
  assunto?: string | null;
  justificativa?: string | null;
}): Promise<Post> {
  const row = {
    brand_id: i.brand_id,
    tipo: i.tipo,
    formato: i.formato,
    legenda: i.legenda,
    hashtags: i.hashtags,
    media: i.media,
    scheduled_at: i.scheduled_at ?? null,
    status: i.status ?? "draft",
    origem: i.origem ?? "manual",
    analista: i.analista ?? null,
    fonte_tipo: i.fonte_tipo ?? null,
    fonte_url: i.fonte_url ?? null,
    fonte_label: i.fonte_label ?? null,
    imagem_prompt: i.imagem_prompt ?? null,
    assunto: i.assunto ?? null,
    justificativa: i.justificativa ?? null,
    // só entra na linha quando há personagem: banco sem a migration 0016 ainda
    // consegue criar post, apenas sem o recurso
    ...(i.influencer_id ? { influencer_id: i.influencer_id } : {}),
    ...(i.idempotency_key ? { idempotency_key: i.idempotency_key } : {}),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [p] = await sql<Post[]>`insert into posts ${sql(row as any)} returning *`;
  return p;
}

export async function deletePost(id: string): Promise<void> {
  await sql`delete from publish_logs where post_id = ${id}`;
  await sql`delete from posts where id = ${id}`;
}

/** rascunhos criados pela automação (origem=auto) ainda parados hoje, por marca */
export async function listTodayAutoDrafts(brandId: string): Promise<Post[]> {
  return sql<Post[]>`
    select * from posts
    where brand_id = ${brandId}
      and origem = 'auto'
      and status = 'draft'
      and deleted_at is null
      and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo')
    order by created_at asc`;
}

/** posts agendados cujo horário já venceu (pro cron publicar) */
export async function listDueScheduled(nowISO: string): Promise<Post[]> {
  return sql<Post[]>`
    select * from posts
    where status = 'scheduled' and scheduled_at is not null and scheduled_at <= ${nowISO}
      and deleted_at is null
    order by scheduled_at asc
    limit 25`;
}

export async function setPostStatus(
  id: string,
  status: PostStatus,
  patch: Partial<Post> & { erro?: string } = {}
): Promise<void> {
  await sql`update posts set status=${status}, external_url=${patch.external_url ?? null}, erro=${
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (patch as any).erro ?? null
  }, updated_at=now() where id=${id}`;
}

/** troca a mídia do post (usado quando a imagem é gerada depois do rascunho) */
export async function setPostMedia(id: string, media: string[]): Promise<void> {
  await sql`update posts set media=${media}, updated_at=now() where id=${id}`;
}

/** salva o prompt de imagem editado na tela de Posts */
/** carimba quem aprovou o post: aparece como selo no card do quadro */
export async function marcarAprovacao(
  id: string,
  quem: string,
  tipo: "manual" | "gestor"
): Promise<void> {
  await sql`update posts set aprovado_por = ${quem}, aprovado_em = now(), aprovacao_tipo = ${tipo}
    where id = ${id}`;
}

export async function setPostImagePrompt(id: string, prompt: string): Promise<void> {
  await sql`update posts set imagem_prompt=${prompt}, updated_at=now() where id=${id}`;
}

// D11: muda o horario de publicacao (usado por Adiar na fila de aprovacao)
export async function setPostSchedule(id: string, iso: string): Promise<void> {
  await sql`update posts set scheduled_at=${iso}, updated_at=now() where id=${id}`;
}

// D09: salva a legenda editada no detalhe do post
export async function setPostLegenda(id: string, legenda: string): Promise<void> {
  await sql`update posts set legenda=${legenda}, updated_at=now() where id=${id}`;
}

// B04: post ja criado com esta chave de idempotencia (ou null)
export async function postPorIdempotencia(key: string): Promise<Post | null> {
  const [p] = await sql<Post[]>`select * from posts where idempotency_key = ${key}`;
  return p ?? null;
}
