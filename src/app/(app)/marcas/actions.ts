"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { copiarRetratosParaR2 } from "@/server/personagens-hf";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { updateBrand, type BrandPatch, donosDeContasIg } from "@/server/brands";
import { addTimeslot, removeTimeslot, listTimeslots } from "@/server/timeslots";
import { exigirMarca, auditar } from "@/server/permissoes";
import { addSource, removeSource, type SourceKind } from "@/server/sources";
import { getOauthSession, deleteOauthSession } from "@/server/oauth";
import { cacheAvatar } from "@/server/media";
import { atualizarFotosDasMarcas } from "@/server/avatars";
import { usernameInstagram } from "@/lib/instagram";
import { estudarSite, garantirDossie } from "@/server/dossie";
import { conferirPilares, type Pilar } from "@/server/pilares";
import { salvarPilares } from "@/server/pilares-db";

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

  // Salvar a marca com um site JÁ É o pedido de leitura do site. O desenho
  // antigo tinha um botão para isso e dependia de alguém lembrar de clicar;
  // ninguém lembrava, e em 11/12/2026 sete marcas estavam com site cadastrado
  // e dossiê vazio. `garantirDossie` não relê o que está em dia e nunca lança,
  // então salvar uma marca continua funcionando mesmo com o site fora do ar.
  await garantirDossie(id);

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
    // Uma conta do Instagram pertence a uma marca so. A lista da tela mostra
    // tudo que o login do Facebook alcanca, entao da para clicar na conta de
    // outro produto sem querer; se isso passasse, o gestor automatico
    // publicaria o conteudo desta marca no Instagram da outra.
    const donos = await donosDeContasIg([acc.igId], brandId);
    const dono = donos.get(acc.igId);
    if (dono) {
      redirect(
        `/marcas/${slug}/conectar?s=${encodeURIComponent(sessionId)}` +
          `&erro=${encodeURIComponent(`Essa conta já é da marca ${dono.nome}. Escolha outra.`)}`,
      );
    }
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

/**
 * Lê o site da marca e grava o dossiê que vira contexto dos agentes.
 *
 * Devolve o erro em vez de redirecionar: a pessoa precisa ver na tela por que
 * não deu certo (site fora do ar, página vazia, IA não configurada), senão
 * clica de novo achando que o botão não funcionou.
 */
export async function estudarSiteAction(
  brandId: string,
  slug: string
): Promise<{ ok: boolean; erro?: string }> {
  await exigirMarca(brandId, "editar", "estudarSite");
  const r = await estudarSite(brandId);
  if (!r.ok) return { ok: false, erro: r.erro };
  await auditar("marca.estudar-site", r.cargo, brandId);
  revalidatePath(`/marcas/${slug}`);
  return { ok: true };
}

/** salva a descrição corrigida à mão, sem reescrever o dossiê inteiro */
export async function salvarDescricaoAction(
  brandId: string,
  slug: string,
  descricao: string
): Promise<{ ok: boolean; erro?: string }> {
  await exigirMarca(brandId, "editar", "salvarDescricao");
  const texto = descricao.trim();
  if (texto.length > 0 && texto.length < 20) {
    return { ok: false, erro: "escreva pelo menos uma frase inteira" };
  }
  await updateBrand(brandId, { descricao: texto || null } as BrandPatch);
  await auditar("marca.descricao", "editada à mão", brandId);
  revalidatePath(`/marcas/${slug}`);
  return { ok: true };
}

/**
 * Conexão manual, para quando o botão do OAuth não completa.
 *
 * Existe porque o fluxo do Facebook depende de configuração no painel da Meta
 * (domínio do app, URI de redirecionamento, modo do app, acesso avançado) e
 * qualquer um desses itens fora do lugar derruba o botão sem dizer o porquê.
 * Nesse caso a pessoa busca o id e o token por fora e cola aqui.
 *
 * O token é conferido contra a Graph API antes de ser gravado: gravar um token
 * inválido faria a marca aparecer como conectada e só falhar na hora de
 * publicar, que é o pior momento para descobrir.
 */
export async function conectarInstagramManual(
  brandId: string,
  slug: string,
  igId: string,
  token: string
): Promise<{ ok: boolean; erro?: string; conta?: string }> {
  await exigirMarca(brandId, "editar", "conectarInstagramManual");
  const id = igId.trim();
  const tk = token.trim();
  if (!/^\d{5,}$/.test(id)) return { ok: false, erro: "o ID da conta do Instagram é só números" };
  if (tk.length < 40) return { ok: false, erro: "esse token parece curto demais para ser válido" };

  try {
    const r = await fetch(
      `https://graph.facebook.com/v21.0/${id}?fields=username,profile_picture_url&access_token=${encodeURIComponent(tk)}`
    );
    const j = (await r.json()) as {
      username?: string;
      profile_picture_url?: string;
      error?: { message?: string };
    };
    if (!r.ok || j.error) {
      return { ok: false, erro: j.error?.message ?? `a Meta respondeu ${r.status}` };
    }
    // a foto da Meta é URL assinada e expira: só a cópia no R2 sobrevive
    const fixa = j.profile_picture_url ? await cacheAvatar(j.profile_picture_url, brandId) : null;
    await updateBrand(brandId, {
      ig_user_id: id,
      ig_token: tk,
      ig_picture: fixa?.url ?? null,
    });
    await auditar("marca.instagram-manual", j.username ?? id, brandId);
    revalidatePath(`/marcas/${slug}`);
    return { ok: true, conta: j.username ?? id };
  } catch (e) {
    return { ok: false, erro: `não consegui falar com a Meta: ${(e as Error).message}` };
  }
}

/** o mesmo caminho manual, para o LinkedIn */
export async function conectarLinkedinManual(
  brandId: string,
  slug: string,
  orgId: string,
  token: string
): Promise<{ ok: boolean; erro?: string }> {
  await exigirMarca(brandId, "editar", "conectarLinkedinManual");
  const id = orgId.trim();
  const tk = token.trim();
  if (!id) return { ok: false, erro: "informe o ID da organização" };
  if (tk.length < 40) return { ok: false, erro: "esse token parece curto demais para ser válido" };
  await updateBrand(brandId, { linkedin_org_id: id, linkedin_token: tk });
  await auditar("marca.linkedin-manual", id, brandId);
  revalidatePath(`/marcas/${slug}`);
  return { ok: true };
}

/**
 * Salva os pilares de conteúdo da marca.
 *
 * Recusa o conjunto sem nenhum pilar ativo: sem pilar não há como decidir
 * sobre o que escrever, e gravar isso deixaria a marca num estado em que o
 * planejamento não teria resposta. Avisos (como passar de cinco) não impedem,
 * porque são questão de gosto editorial, não de funcionamento.
 */
export async function salvarPilaresAction(
  brandId: string,
  slug: string,
  pilares: Pilar[]
): Promise<{ ok: boolean; erro?: string; avisos?: string[] }> {
  await exigirMarca(brandId, "editar", "salvarPilares");

  const problemas = conferirPilares(pilares);
  const erro = problemas.find((p) => p.nivel === "erro");
  if (erro) return { ok: false, erro: erro.texto };

  await salvarPilares(brandId, pilares);
  await auditar("marca.pilares", `${pilares.filter((p) => p.ativo).length} ativos`, brandId);
  revalidatePath(`/marcas/${slug}`);
  return { ok: true, avisos: problemas.map((p) => p.texto) };
}

/**
 * Tira os retratos dos personagens da origem e guarda a cópia aqui.
 *
 * A URL que a Higgsfield devolve pode sair do ar: foi assim que as fotos das
 * marcas se perderam antes, salvas como link de terceiro que expirou semanas
 * depois. Enquanto a cópia não acontece, a tela diz que o rosto é emprestado.
 */
export async function copiarRetratosAction(): Promise<
  { ok: true; copiados: number; falhas: string[] } | { ok: false; error: string; falhas: string[] }
> {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return { ok: false, error: "faça login de novo", falhas: [] };
  const r = await copiarRetratosParaR2();
  revalidatePath("/marcas");
  return { ok: true, ...r };
}
