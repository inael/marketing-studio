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
import { criarInfluencersComIA } from "@/server/influencers-ia";
import { hfGenerate } from "@/server/higgsfield";
import { saveRemoteMedia } from "@/server/media";
import { DEFAULT_IMAGE_MODEL } from "@/lib/models";

async function requireAuth() {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function gerarComIA(formData: FormData): Promise<void> {
  await requireAuth();
  const brandId = str(formData, "brand_id") || null;
  const r = await criarInfluencersComIA({
    brandId,
    quantidade: Number(str(formData, "quantidade")) || 1,
    briefing: str(formData, "briefing") || undefined,
  });
  revalidatePath("/influencers");
  redirect(r.ok ? "/influencers" : `/influencers?erro=${encodeURIComponent(r.error)}`);
}

export async function criarNaMao(formData: FormData): Promise<void> {
  await requireAuth();
  const nome = str(formData, "nome");
  if (!nome) redirect("/influencers?erro=" + encodeURIComponent("o personagem precisa de um nome"));
  await createInfluencer({
    brand_id: str(formData, "brand_id") || null,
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
  revalidatePath("/influencers");
  redirect("/influencers");
}

export async function salvarInfluencer(id: string, formData: FormData): Promise<void> {
  await requireAuth();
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
  revalidatePath("/influencers");
  redirect("/influencers");
}

export async function removerInfluencer(id: string): Promise<void> {
  await requireAuth();
  await deleteInfluencer(id);
  revalidatePath("/influencers");
  redirect("/influencers");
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

  const r = await hfGenerate(DEFAULT_IMAGE_MODEL, {
    prompt: promptRetrato(inf),
    aspect_ratio: "1:1",
    resolution: "1080p",
  });
  if (r.error || !r.imageUrl) return { ok: false, error: r.error ?? "a IA não devolveu imagem" };

  const url = await saveRemoteMedia(r.imageUrl, inf.brand_id, "influencer");
  await updateInfluencer(id, { foto_url: url });
  revalidatePath("/influencers");
  return { ok: true };
}
