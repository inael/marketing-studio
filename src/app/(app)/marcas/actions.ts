"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLogtoContext } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/logto";
import { updateBrand, type BrandPatch } from "@/server/brands";
import { addTimeslot, removeTimeslot, listTimeslots } from "@/server/timeslots";
import { exigirMarca, auditar } from "@/server/permissoes";
import { addSource, removeSource, type SourceKind } from "@/server/sources";
import { getOauthSession, deleteOauthSession } from "@/server/oauth";
import { cacheAvatar } from "@/server/media";
import { atualizarFotosDasMarcas } from "@/server/avatars";
import { usernameInstagram } from "@/lib/instagram";

async function requireAuth() {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveBrand(id: string, formData: FormData) {
  await exigirMarca(id, "editar", "saveBrand");
  await auditar("marca.salvar", String(formData.get("nome") ?? id), id);
  await requireAuth();

  const patch: BrandPatch = {
    nome: str(formData, "nome"),
    cor_principal: str(formData, "cor_principal"),
    site_url: str(formData, "site_url"),
    cidade: str(formData, "cidade") || null,
    fonte: str(formData, "fonte"),
    tom_voz: str(formData, "tom_voz"),
    ig_user_id: str(formData, "ig_user_id") || null,
    linkedin_org_id: str(formData, "linkedin_org_id") || null,
    ativo: formData.get("ativo") === "on",
  };

  // tokens só são alterados se um novo for digitado (não sobrescreve com vazio)
  const igTok = str(formData, "ig_token");
  if (igTok) patch.ig_token = igTok;
  const lkTok = str(formData, "linkedin_token");
  if (lkTok) patch.linkedin_token = lkTok;

  await updateBrand(id, patch);
  revalidatePath("/marcas");
  redirect("/marcas");
}

export async function addSlot(brandId: string, slug: string, formData: FormData) {
  await exigirMarca(brandId, "editar", "addSlot");
  await requireAuth();
  const weekday = Number(formData.get("weekday"));
  const [h, m] = str(formData, "time").split(":").map(Number);
  if (Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 && Number.isFinite(h)) {
    await addTimeslot(brandId, weekday, h, Number.isFinite(m) ? m : 0);
  }
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

export async function removeSlot(id: string, slug: string) {
  await requireAuth();
  await removeTimeslot(id);
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

export async function addSourceAction(brandId: string, slug: string, formData: FormData) {
  await requireAuth();
  const kind = String(formData.get("kind") ?? "") as SourceKind;
  let value = str(formData, "value");
  if (kind === "competitor") value = usernameInstagram(value) ?? "";
  if ((kind === "rss" || kind === "competitor") && value) {
    await addSource(brandId, kind, value);
  }
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

/** Adiciona concorrente já conferido na busca. Diferente do form: não redireciona,
 *  devolve o resultado para a tela mostrar o erro sem perder o que foi digitado. */
export async function addCompetitor(
  brandId: string,
  slug: string,
  bruto: string
): Promise<{ ok: boolean; error?: string }> {
  await requireAuth();
  const username = usernameInstagram(bruto);
  if (!username) return { ok: false, error: "perfil inválido" };
  await addSource(brandId, "competitor", username);
  revalidatePath(`/marcas/${slug}`);
  return { ok: true };
}

export async function removeSourceAction(id: string, slug: string) {
  await requireAuth();
  await removeSource(id);
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

export async function setBrandLogo(brandId: string, slug: string, url: string): Promise<{ ok: boolean }> {
  await requireAuth();
  await updateBrand(brandId, { logo_url: url });
  revalidatePath("/marcas");
  revalidatePath(`/marcas/${slug}`);
  return { ok: true };
}

/** Puxa a foto de perfil das contas IG conectadas e fixa no R2.
 *  Roda no servidor de produção, onde os tokens de env estão disponíveis.
 *  A lógica vive em `server/avatars` porque o cron diário usa a mesma. */
export async function refreshBrandPhotos() {
  await requireAuth();
  await atualizarFotosDasMarcas();
  revalidatePath("/marcas");
  redirect("/marcas");
}

export async function finalizeInstagram(
  brandId: string,
  slug: string,
  sessionId: string,
  igId: string
) {
  await requireAuth();
  const session = await getOauthSession(sessionId);
  const acc = session?.accounts?.find((a: { igId: string }) => a.igId === igId) as
    | { igId: string; pageToken: string; picture?: string | null }
    | undefined;
  if (acc) {
    // a foto vem como URL assinada do CDN da Meta e expira em semanas. Só vale
    // guardar a cópia no R2: salvar a assinada deixa o avatar quebrado depois.
    const fixa = acc.picture ? await cacheAvatar(acc.picture, brandId) : null;
    await updateBrand(brandId, {
      ig_user_id: acc.igId,
      ig_token: acc.pageToken,
      ig_picture: fixa?.url ?? null,
    });
    await deleteOauthSession(sessionId);
  }
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

export async function finalizeLinkedin(
  brandId: string,
  slug: string,
  sessionId: string,
  orgId: string
) {
  await requireAuth();
  const session = await getOauthSession(sessionId);
  const org = session?.orgs?.find((o: { orgId: string }) => o.orgId === orgId) as
    | { orgId: string; token: string }
    | undefined;
  if (org) {
    await updateBrand(brandId, { linkedin_org_id: org.orgId, linkedin_token: org.token });
    await deleteOauthSession(sessionId);
  }
  revalidatePath(`/marcas/${slug}`);
  redirect(`/marcas/${slug}`);
}

// D25: pintar a grade. Clicar numa celula liga ou desliga aquela janela.
export async function toggleSlot(brandId: string, slug: string, weekday: number, hour: number) {
  await exigirMarca(brandId, "editar", "toggleSlot");
  await requireAuth();
  const atuais = await listTimeslots(brandId);
  const achado = atuais.find((s) => s.weekday === weekday && s.hour === hour);
  if (achado) await removeTimeslot(achado.id);
  else await addTimeslot(brandId, weekday, hour, 0);
  revalidatePath(`/marcas/${slug}`);
}
