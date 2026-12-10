"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLogtoContext } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/logto";
import {
  createInfluencer,
  deleteInfluencer,
  getInfluencer,
  promptRetrato,
  updateInfluencer,
} from "@/server/influencers";
import { getBrandById } from "@/server/brands";
import { criarInfluencersComIA } from "@/server/influencers-ia";
import { gerarImagem } from "@/server/imagem";
import { iaPausadaPara } from "@/server/ia-guarda";

async function requireAuth() {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

// Os personagens moram dentro da ficha da marca (#influenciadores). Sem marca, volta à visão geral.
// O destino é sempre montado aqui, a partir do slug da marca: nunca um caminho vindo do formulário.
async function destinoDe(brandId: string | null, erro?: string): Promise<string> {
  const marca = brandId ? await getBrandById(brandId) : null;
  const base = marca ? `/marcas/${marca.slug}` : "/marcas";
  const query = erro ? `?erro=${encodeURIComponent(erro)}` : "";
  return `${base}${query}#influenciadores`;
}

export async function gerarComIA(formData: FormData): Promise<void> {
  await requireAuth();
  const brandId = str(formData, "brand_id") || null;
  const r = await criarInfluencersComIA({
    brandId,
    quantidade: Number(str(formData, "quantidade")) || 1,
    briefing: str(formData, "briefing") || undefined,
  });
  revalidatePath("/marcas", "layout");
  redirect(await destinoDe(brandId, r.ok ? undefined : r.error));
}

export async function criarNaMao(formData: FormData): Promise<void> {
  await requireAuth();
  const nome = str(formData, "nome");
  const brandId = str(formData, "brand_id") || null;
  if (!nome) redirect(await destinoDe(brandId, "o personagem precisa de um nome"));
  await createInfluencer({
    brand_id: brandId,
    nome,
    arroba: str(formData, "arroba").replace(/^@+/, "").toLowerCase() || null,
    genero: str(formData, "genero") || null,
    idade: Number(str(formData, "idade")) || null,
    cidade: str(formData, "cidade") || null,
    nicho: str(formData, "nicho") || null,
    bio: str(formData, "bio") || null,
    aparencia: str(formData, "aparencia"),
    voz: str(formData, "voz") || null,
  });
  revalidatePath("/marcas", "layout");
  redirect(await destinoDe(brandId));
}

export async function salvarInfluencer(id: string, formData: FormData): Promise<void> {
  await requireAuth();
  const atual = await getInfluencer(id);
  await updateInfluencer(id, {
    nome: str(formData, "nome"),
    arroba: str(formData, "arroba").replace(/^@+/, "").toLowerCase() || null,
    idade: Number(str(formData, "idade")) || null,
    cidade: str(formData, "cidade") || null,
    nicho: str(formData, "nicho") || null,
    bio: str(formData, "bio") || null,
    aparencia: str(formData, "aparencia"),
    voz: str(formData, "voz") || null,
    ativo: formData.get("ativo") === "on",
  });
  revalidatePath("/marcas", "layout");
  redirect(await destinoDe(atual?.brand_id ?? null));
}

export async function removerInfluencer(id: string): Promise<void> {
  await requireAuth();
  const atual = await getInfluencer(id);
  await deleteInfluencer(id);
  revalidatePath("/marcas", "layout");
  redirect(await destinoDe(atual?.brand_id ?? null));
}

/**
 * Gera o retrato de referência do personagem.
 *
 * Serve a duas coisas: dar rosto à ficha na tela e, principalmente, deixar a
 * pessoa conferir se a descrição de aparência produz mesmo quem ela imaginou,
 * antes de a cara aparecer numa publicação.
 */
export async function gerarRetrato(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAuth();
  const inf = await getInfluencer(id);
  if (!inf) return { ok: false, error: "personagem não encontrado" };
  if (inf.aparencia.trim().length < 20) {
    return { ok: false, error: "descreva a aparência com mais detalhe antes de gerar o retrato" };
  }

  const pausada = await iaPausadaPara(inf.brand_id);
  if (pausada) return { ok: false, error: pausada };

  // Pela assinatura da Higgsfield, como toda arte do estúdio. A cópia no R2
  // já sai feita de dentro de gerarImagem.
  const r = await gerarImagem(promptRetrato(inf), inf.brand_id, "quadrado");
  if (!r.ok) return { ok: false, error: r.erro };

  await updateInfluencer(id, { foto_url: r.url });
  revalidatePath("/marcas", "layout");
  return { ok: true };
}
