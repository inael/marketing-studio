import { sql } from "./db";

// A regra que transforma o padrão em prompt mora em `padrao-visual.ts`, que não
// abre banco: ela é pura e precisa rodar nos testes sem subir o app. Aqui ela é
// só reexportada, para quem já importa deste módulo não ter de saber disso.
export { trechoDoPadraoVisual, referenciasMudas } from "./padrao-visual";

export const ANGULOS = [
  { id: "rosto_frente", rotulo: "Rosto de frente", grupo: "rosto" },
  { id: "rosto_perfil_esq", rotulo: "Rosto perfil esquerdo", grupo: "rosto" },
  { id: "rosto_perfil_dir", rotulo: "Rosto perfil direito", grupo: "rosto" },
  { id: "rosto_diagonal", rotulo: "Rosto 3/4", grupo: "rosto" },
  { id: "corpo_frente", rotulo: "Corpo de frente", grupo: "corpo" },
  { id: "corpo_lateral_esq", rotulo: "Corpo lateral esquerda", grupo: "corpo" },
  { id: "corpo_lateral_dir", rotulo: "Corpo lateral direita", grupo: "corpo" },
  { id: "corpo_costas", rotulo: "Corpo de costas", grupo: "corpo" },
] as const;

export type Angulo = (typeof ANGULOS)[number]["id"];

export const MAX_ESTILO = 10;
export const MIN_ESTILO_RECOMENDADO = 5;
export const MAX_PERSONAGENS = 10;

/**
 * Teto por tipo de post, mais baixo que o da marca de propósito.
 *
 * Seis imagens já descrevem um padrão: a sétima costuma ser uma variação que
 * puxa o resultado para a média em vez de apertar o alvo. E o custo de manter
 * isto é humano, não de armazenamento: ninguém revisa quarenta referências
 * espalhadas por seis tipos.
 */
export const MAX_POR_PILAR = 6;

export type EstiloRef = {
  id: string;
  url: string;
  ordem: number;
  /** null quando a referência vale para a marca toda, não para um tipo só */
  pilar: string | null;
  /** o que esta imagem está ali para ensinar; entra no prompt */
  nota: string | null;
  /** o post de onde ela saiu, para voltar ao original */
  fonte_url: string | null;
};
export type Personagem = { id: string; nome: string; fotos: Partial<Record<Angulo, string>> };

const CAMPOS = sql`id, url, ordem, pilar, nota, fonte_url`;

/** o padrão GERAL da marca: as referências sem pilar */
export async function listEstilo(brandId: string): Promise<EstiloRef[]> {
  return sql<EstiloRef[]>`select ${CAMPOS} from referencias_estilo
    where brand_id = ${brandId} and tipo = 'estilo' and pilar is null
    order by ordem, created_at`;
}

/**
 * As referências de cada tipo de post, agrupadas.
 *
 * Uma consulta e não uma por pilar: são seis tipos, e seis idas ao banco para
 * desenhar uma tela é o jeito de ela ficar lenta sem ninguém saber onde.
 */
export async function estiloPorPilar(brandId: string): Promise<Map<string, EstiloRef[]>> {
  const linhas = await sql<EstiloRef[]>`select ${CAMPOS} from referencias_estilo
    where brand_id = ${brandId} and tipo = 'estilo' and pilar is not null
    order by pilar, ordem, created_at`;
  const mapa = new Map<string, EstiloRef[]>();
  for (const l of linhas) {
    const lista = mapa.get(l.pilar!) ?? [];
    lista.push(l);
    mapa.set(l.pilar!, lista);
  }
  return mapa;
}

/**
 * O padrão que vale para um post deste pilar.
 *
 * O do tipo ganha do geral quando existe, e não soma: se alguém se deu o
 * trabalho de dizer como uma notícia deve se parecer, misturar isso com o
 * estilo médio da marca desfaria exatamente o ajuste que foi feito. Sem
 * referência do tipo, o geral vale, que é o comportamento de antes.
 */
export async function padraoDoPilar(
  brandId: string,
  pilar: string | null
): Promise<{ refs: EstiloRef[]; doPilar: boolean }> {
  if (pilar) {
    const doPilar = await sql<EstiloRef[]>`select ${CAMPOS} from referencias_estilo
      where brand_id = ${brandId} and tipo = 'estilo' and pilar = ${pilar}
      order by ordem, created_at`;
    if (doPilar.length > 0) return { refs: doPilar, doPilar: true };
  }
  return { refs: await listEstilo(brandId), doPilar: false };
}

export async function countEstilo(brandId: string, pilar: string | null = null): Promise<number> {
  const [r] = pilar
    ? await sql<{ n: number }[]>`select count(*)::int as n from referencias_estilo
        where brand_id = ${brandId} and tipo = 'estilo' and pilar = ${pilar}`
    : await sql<{ n: number }[]>`select count(*)::int as n from referencias_estilo
        where brand_id = ${brandId} and tipo = 'estilo' and pilar is null`;
  return r?.n ?? 0;
}

export async function addEstilo(
  brandId: string,
  url: string,
  extras: { pilar?: string | null; nota?: string | null; fonte_url?: string | null } = {}
): Promise<void> {
  const [r] = await sql<{ n: number }[]>`select coalesce(max(ordem), 0)::int + 1 as n
    from referencias_estilo where brand_id = ${brandId}`;
  await sql`insert into referencias_estilo (brand_id, url, ordem, pilar, nota, fonte_url)
    values (${brandId}, ${url}, ${r?.n ?? 1}, ${extras.pilar ?? null}, ${extras.nota ?? null},
      ${extras.fonte_url ?? null})`;
}

export async function removeEstilo(id: string, brandId: string): Promise<void> {
  await sql`delete from referencias_estilo where id = ${id} and brand_id = ${brandId}`;
}

/** troca o que a referência ensina, ou de onde ela veio */
export async function anotarEstilo(
  id: string,
  brandId: string,
  patch: { nota?: string | null; fonte_url?: string | null }
): Promise<void> {
  if (patch.nota !== undefined) {
    await sql`update referencias_estilo set nota = ${patch.nota} where id = ${id} and brand_id = ${brandId}`;
  }
  if (patch.fonte_url !== undefined) {
    await sql`update referencias_estilo set fonte_url = ${patch.fonte_url} where id = ${id} and brand_id = ${brandId}`;
  }
}

export async function listPersonagens(brandId: string): Promise<Personagem[]> {
  const rows = await sql<{ id: string; nome: string }[]>`select id, nome from personagens where brand_id = ${brandId} order by created_at`;
  if (rows.length === 0) return [];
  const fotos = await sql<{ personagem_id: string; angulo: Angulo; url: string }[]>`
    select personagem_id, angulo, url from personagem_fotos where personagem_id in ${sql(rows.map((r) => r.id))}`;
  return rows.map((r) => ({
    id: r.id,
    nome: r.nome,
    fotos: Object.fromEntries(fotos.filter((f) => f.personagem_id === r.id).map((f) => [f.angulo, f.url])),
  }));
}

export async function countPersonagens(brandId: string): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from personagens where brand_id = ${brandId}`;
  return r?.n ?? 0;
}

export async function addPersonagem(brandId: string, nome: string): Promise<void> {
  await sql`insert into personagens (brand_id, nome) values (${brandId}, ${nome})`;
}

export async function removePersonagem(id: string, brandId: string): Promise<void> {
  await sql`delete from personagens where id = ${id} and brand_id = ${brandId}`;
}

export async function setPersonagemFoto(personagemId: string, angulo: Angulo, url: string): Promise<void> {
  await sql`insert into personagem_fotos (personagem_id, angulo, url) values (${personagemId}, ${angulo}, ${url})
    on conflict (personagem_id, angulo) do update set url = excluded.url, updated_at = now()`;
}

export async function removePersonagemFoto(personagemId: string, angulo: Angulo): Promise<void> {
  await sql`delete from personagem_fotos where personagem_id = ${personagemId} and angulo = ${angulo}`;
}

/** marca do personagem, para checar permissao antes de alterar */
export async function brandDoPersonagem(personagemId: string): Promise<string | null> {
  const [r] = await sql<{ brand_id: string }[]>`select brand_id from personagens where id = ${personagemId}`;
  return r?.brand_id ?? null;
}
