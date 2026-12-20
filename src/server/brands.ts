import { sql } from "./db";

export type Brand = {
  timezone?: string | null;
  id: string;
  slug: string;
  nome: string;
  cor_principal: string;
  cor_apoio: string[];
  fonte: string;
  tom_voz: string;
  ig_user_id: string | null;
  ig_token: string | null;
  ig_picture: string | null;
  logo_url: string | null;
  linkedin_org_id: string | null;
  linkedin_token: string | null;
  site_url: string;
  cidade: string | null;
  ativo: boolean;
  // B19: o que a empresa é, estudado a partir do site. Opcionais porque antes
  // da migração 0019 as colunas não existem.
  descricao?: string | null;
  dossie?: import("./dossie").Dossie | null;
  dossie_em?: string | null;
  dossie_fonte?: string | null;
};

/** avatar da marca: logo enviada manualmente > foto do Instagram > nada. */
export function avatarOf(b: { logo_url: string | null; ig_picture: string | null }): string | null {
  return b.logo_url ?? b.ig_picture ?? null;
}

export async function getBrand(slug: string): Promise<Brand | null> {
  const [b] = await sql<Brand[]>`select * from brands where slug = ${slug} limit 1`;
  return b ?? null;
}

export async function getBrandById(id: string): Promise<Brand | null> {
  const [b] = await sql<Brand[]>`select * from brands where id = ${id} limit 1`;
  return b ?? null;
}

/**
 * Quem ja usa cada conta do Instagram, fora a marca informada.
 *
 * Existe porque a tela de conectar lista TODAS as contas que o login do
 * Facebook alcanca, inclusive as que ja pertencem a outras marcas. Sem esta
 * consulta, um clique curioso vincula a conta de um produto a outro, e o
 * gestor automatico passa a publicar no Instagram errado.
 */
export async function donosDeContasIg(
  igIds: string[],
  exceto: string,
): Promise<Map<string, { slug: string; nome: string }>> {
  if (igIds.length === 0) return new Map();
  const linhas = await sql<{ ig_user_id: string; slug: string; nome: string }[]>`
    select ig_user_id, slug, nome from brands
    where ig_user_id = any(${igIds}) and id <> ${exceto}`;
  return new Map(linhas.map((l) => [l.ig_user_id, { slug: l.slug, nome: l.nome }]));
}

/** só marcas ativas (uso operacional: criar/publicar) */
export async function listBrands(): Promise<Brand[]> {
  return sql<Brand[]>`select * from brands where ativo order by nome`;
}

/** todas, ativas primeiro (tela de gestão) */
export async function listAllBrands(): Promise<Brand[]> {
  return sql<Brand[]>`select * from brands order by ativo desc, nome`;
}

export type BrandPatch = Partial<
  Pick<
    Brand,
    | "nome"
    | "cor_principal"
    | "cor_apoio"
    | "fonte"
    | "tom_voz"
    | "ig_user_id"
    | "ig_token"
    | "ig_picture"
    | "logo_url"
    | "linkedin_org_id"
    | "linkedin_token"
    | "site_url"
    | "cidade"
    | "ativo"
  >
>;

export async function updateBrand(id: string, patch: BrandPatch): Promise<void> {
  const keys = Object.keys(patch) as string[];
  if (keys.length === 0) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql`update brands set ${sql(patch as any, ...keys)} where id = ${id}`;
}

export async function createBrand(
  input: Pick<Brand, "slug" | "nome" | "cor_principal" | "fonte" | "tom_voz" | "site_url"> &
    Partial<Brand>
): Promise<Brand> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [b] = await sql<Brand[]>`insert into brands ${sql(input as any)} returning *`;
  return b;
}
