import { sql } from "./db";

export type Influencer = {
  id: string;
  brand_id: string | null;
  nome: string;
  arroba: string | null;
  genero: string | null;
  idade: number | null;
  cidade: string | null;
  nicho: string | null;
  bio: string | null;
  aparencia: string;
  voz: string | null;
  foto_url: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type InfluencerNovo = Omit<Influencer, "id" | "created_at" | "updated_at" | "ativo" | "foto_url"> &
  Partial<Pick<Influencer, "foto_url" | "ativo">>;

/** os da marca mais os globais (brand_id null), ativos primeiro */
export async function listInfluencers(brandId?: string | null): Promise<Influencer[]> {
  return brandId
    ? sql<Influencer[]>`select * from influencers
        where brand_id = ${brandId} or brand_id is null
        order by ativo desc, nome`
    : sql<Influencer[]>`select * from influencers order by ativo desc, nome`;
}

export async function getInfluencer(id: string): Promise<Influencer | null> {
  const [i] = await sql<Influencer[]>`select * from influencers where id = ${id} limit 1`;
  return i ?? null;
}

export async function createInfluencer(i: InfluencerNovo): Promise<Influencer> {
  const [novo] = await sql<Influencer[]>`
    insert into influencers (brand_id, nome, arroba, genero, idade, cidade, nicho, bio, aparencia, voz, foto_url)
    values (${i.brand_id}, ${i.nome}, ${i.arroba}, ${i.genero}, ${i.idade}, ${i.cidade},
            ${i.nicho}, ${i.bio}, ${i.aparencia}, ${i.voz}, ${i.foto_url ?? null})
    returning *`;
  return novo;
}

export type InfluencerPatch = Partial<
  Pick<Influencer, "nome" | "arroba" | "genero" | "idade" | "cidade" | "nicho" | "bio" | "aparencia" | "voz" | "foto_url" | "ativo" | "brand_id">
>;

export async function updateInfluencer(id: string, patch: InfluencerPatch): Promise<void> {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql`update influencers set ${sql(patch as any, ...keys)}, updated_at = now() where id = ${id}`;
}

export async function deleteInfluencer(id: string): Promise<void> {
  await sql`delete from influencers where id = ${id}`;
}

/**
 * Prompt da peça com o personagem dentro.
 *
 * A ordem importa: a aparência vem antes da cena porque modelo de imagem pesa
 * mais o começo do texto, e o que não pode variar entre um post e outro é o
 * rosto. O fecho é a receita de UGC: celular na mão, luz do ambiente, nada de
 * estúdio. Sem isso o modelo entrega publicidade de banco, não vídeo de gente.
 */
export function promptComPersonagem(inf: Influencer, cena: string, vertical = false): string {
  const partes = [
    `Foto no estilo UGC (conteúdo de pessoa real, não publicidade).`,
    `PESSOA (sempre a mesma em todas as peças): ${inf.aparencia}`,
    inf.idade ? `Aparenta ${inf.idade} anos.` : "",
    `CENA: ${cena}`,
    `Registro: foto de celular, luz natural do ambiente, enquadramento ${vertical ? "vertical 9:16, selfie ou braço estendido" : "quadrado"}, textura real de pele, leve grão.`,
    `Proibido: aparência de banco de imagens, pose de estúdio, iluminação de anúncio, texto na imagem, marca d'água, roxo ou neon, cara de IA.`,
  ];
  return partes.filter(Boolean).join(" ");
}

/** só a aparência, para gerar o retrato de referência do personagem */
export function promptRetrato(inf: Influencer): string {
  return [
    `Retrato de referência no estilo UGC: ${inf.aparencia}`,
    inf.idade ? `Aparenta ${inf.idade} anos.` : "",
    `Meio corpo, olhando para a câmera, expressão natural e simpática, fundo de ambiente comum (casa ou rua), luz natural.`,
    `Foto de celular, textura real de pele, sem maquiagem pesada.`,
    `Proibido: estúdio, fundo infinito, texto na imagem, marca d'água, cara de IA.`,
  ]
    .filter(Boolean)
    .join(" ");
}
