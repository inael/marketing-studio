"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { setSettings } from "@/server/settings";
import { auditar } from "@/server/permissoes";
import { ETAPAS } from "@/server/etapas";
import { parseHorarios } from "@/server/ciclo";
import { chaveDaDecisao, DECISOES, MODOS_GESTOR } from "@/server/gestor-modo";
import { gerarImagem } from "@/server/imagem";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveConfig(formData: FormData) {
  await auditar("configuracao.salvar", "integrações");
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");

  const patch: Record<string, string | undefined> = {
    ai_provider: str(formData, "ai_provider") || "usetokia",
    usetokia_base_url: str(formData, "usetokia_base_url"),
    usetokia_model: str(formData, "usetokia_model"),
    litellm_base_url: str(formData, "litellm_base_url"),
    litellm_model: str(formData, "litellm_model"),
  };

  // secrets: só grava se um novo valor for digitado (nunca sobrescreve com vazio)
  const uk = str(formData, "usetokia_api_key");
  if (uk) patch.usetokia_api_key = uk;
  const lk = str(formData, "litellm_api_key");
  if (lk) patch.litellm_api_key = lk;
  const hk = str(formData, "higgsfield_api_key");
  if (hk) patch.higgsfield_api_key = hk;
  const hs = str(formData, "higgsfield_api_secret");
  if (hs) patch.higgsfield_api_secret = hs;
  patch.higgsfield_model = str(formData, "higgsfield_model");
  const ek = str(formData, "elevenlabs_api_key");
  if (ek) patch.elevenlabs_api_key = ek;
  const ev = str(formData, "elevenlabs_voice_id");
  patch.elevenlabs_voice_id = ev;

  // automação (checkbox: ausente = desligado)
  patch.automacao_ativa = formData.get("automacao_ativa") === "on" ? "on" : "off";
  patch.automacao_gestor = formData.get("automacao_gestor") === "on" ? "on" : "off";

  // Arte: limites da assinatura e o desvio pelo OpenRouter. Estes três
  // primeiros existiam só no banco, editados à mão; o piso é o que segurou a
  // geração por uma semana sem ninguém conseguir ver de onde vinha.
  patch.arte_automatica = formData.get("arte_automatica") === "on" ? "on" : "off";
  const teto = Number(str(formData, "arte_teto_creditos"));
  if (Number.isFinite(teto) && teto >= 0 && teto <= 10000) patch.arte_teto_creditos = String(Math.round(teto));
  const piso = Number(str(formData, "arte_piso_saldo"));
  if (Number.isFinite(piso) && piso >= 0 && piso <= 100000) patch.arte_piso_saldo = String(Math.round(piso));
  patch.openrouter_arte = formData.get("openrouter_arte") === "on" ? "on" : "off";
  // chave write-only, como as outras: campo em branco não apaga o que está lá
  const orKey = str(formData, "openrouter_api_key");
  if (orKey) patch.openrouter_api_key = orKey;
  patch.openrouter_imagem_modelo = str(formData, "openrouter_imagem_modelo");

  // Ciclo diário: a janela em que o dia inteiro nasce e vai pro ar.
  // Valores fora do razoável são descartados aqui, não gravados torto: o quadro
  // inteiro é desenhado em cima desses números.
  patch.ciclo_ativo = formData.get("ciclo_ativo") === "on" ? "on" : "off";
  // O posto do gestor por IA. A chave booleana antiga continua sendo escrita em
  // par: ela é lida como fallback por quem vem de antes dos três postos, e duas
  // verdades sobre a mesma coisa divergindo quebraria o quadro.
  const modo = str(formData, "gestor_modo");
  if ((MODOS_GESTOR as readonly string[]).includes(modo)) {
    patch.gestor_modo = modo;
    patch.auto_aprovar_no_prazo = modo === "auto" ? "on" : "off";
  }
  // O posto de cada decisão. "padrao" é gravado como está, e não apagado: a
  // leitura já ignora valor fora da lista e cai no geral, então gravar a
  // palavra é mais simples que apagar a linha e deixa o banco legível.
  for (const d of DECISOES) {
    const v = str(formData, chaveDaDecisao(d));
    if (v) patch[chaveDaDecisao(d)] = (MODOS_GESTOR as readonly string[]).includes(v) ? v : "padrao";
  }
  const horarios = parseHorarios(str(formData, "ciclo_horarios"));
  if (horarios.length) patch.ciclo_horarios = horarios.join(",");
  const ppc = Number(str(formData, "ciclo_posts_por_ciclo"));
  if (Number.isFinite(ppc) && ppc >= 1 && ppc <= 20) patch.ciclo_posts_por_ciclo = String(Math.round(ppc));
  const dur = Number(str(formData, "ciclo_duracao_min"));
  if (Number.isFinite(dur) && dur >= 5 && dur <= 24 * 60) patch.ciclo_duracao_min = String(Math.round(dur));
  const tz = str(formData, "ciclo_timezone");
  if (tz) patch.ciclo_timezone = tz;
  for (const e of ETAPAS) {
    const v = Number(str(formData, `ciclo_min_${e}`));
    if (Number.isFinite(v) && v >= 0 && v <= 24 * 60) patch[`ciclo_min_${e}`] = String(Math.round(v));
  }

  // Twitter/X (fonte via scraper self-host). Usuario/email visiveis; senha write-only.
  patch.twitter_username = str(formData, "twitter_username");
  patch.twitter_email = str(formData, "twitter_email");
  const tw = str(formData, "twitter_password");
  if (tw) patch.twitter_password = tw;

  await setSettings(patch);
  revalidatePath("/config");
  redirect("/config?ok=1&aviso=ok&msg=" + encodeURIComponent("Configurações salvas."));
}

/**
 * Gera uma imagem pelo desvio do OpenRouter, para conferir o caminho inteiro.
 *
 * Exercita o que o cron vai exercitar sozinho no dia em que a assinatura
 * secar: a chave, o modelo e a cópia no bucket. Descobrir que a chave estava
 * errada naquele dia é descobrir tarde demais.
 *
 * O prompt é fixo e sem marca nenhuma: o teste é da ligação, não do estilo, e
 * uma peça de marca gerada aqui acabaria usada como se fosse aprovada.
 */
export async function testarDesvioDaArte(): Promise<
  | { ok: true; url: string; custo: number; modelo: string; segundos: number }
  | { ok: false; erro: string }
> {
  await auditar("configuracao.testar-desvio", "arte");
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");

  const comeco = Date.now();
  const r = await gerarImagem(
    "Fotografia de produto minimalista: um cubo de vidro fosco sobre fundo cinza claro, luz suave de estúdio, sem texto e sem pessoas.",
    null,
    "quadrado",
    null,
    { direto: "openrouter" },
  );
  if (!r.ok) return { ok: false, erro: r.erro };
  return {
    ok: true,
    url: r.url,
    custo: r.custoUsd ?? 0,
    modelo: r.modelo ?? "",
    segundos: Math.round((Date.now() - comeco) / 100) / 10,
  };
}
