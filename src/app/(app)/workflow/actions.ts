"use server";

import { revalidatePath } from "next/cache";
import { moverEtapa, type AcaoEtapa, type ResultadoEtapa } from "@/server/workflow";
import { cancelarCicloAvulso, ciclosAvulsosRecentes, criarCicloAvulso } from "@/server/ciclos-db";
import { getCiclo, setSettings } from "@/server/settings";
import { auditar, usuarioAtual } from "@/server/permissoes";
import { aceitarParecer, escreverParecer, recusarParecer } from "@/server/gestor";
import { MODOS_GESTOR, type ModoGestor } from "@/server/gestor-modo";
import { escreverRoteiro, gerarQuadroDaCena } from "@/server/roteiro";
import { atualizarCena } from "@/server/cenas";

// Botões do quadro: avançar, aprovar ou devolver (com motivo) a etapa do post.
export async function moverEtapaAction(id: string, acao: AcaoEtapa, motivo?: string): Promise<ResultadoEtapa> {
  const r = await moverEtapa(id, acao, motivo ?? null);
  if (r.ok) revalidatePath("/workflow");
  return r;
}

/**
 * Abre um ciclo avulso começando agora.
 *
 * Não reaproveita a janela agendada: grava uma própria, com início no instante
 * do clique. É isso que permite rodar um ciclo extra às 15h40 sem mexer na
 * configuração nem esperar o horário seguinte.
 */
export async function iniciarCicloAgora(
  duracaoMin?: number,
  postsAlvo?: number
): Promise<{ ok: true; fimISO: string } | { ok: false; error: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo para iniciar um ciclo" };

  const cfg = await getCiclo();
  const dur = Number.isFinite(duracaoMin) && duracaoMin! >= 5 && duracaoMin! <= 24 * 60
    ? Math.round(duracaoMin!)
    : cfg.duracaoMin;
  const alvo = Number.isFinite(postsAlvo) && postsAlvo! >= 1 && postsAlvo! <= 20 ? Math.round(postsAlvo!) : null;

  const agora = new Date();
  const emCurso = (await ciclosAvulsosRecentes(agora)).find(
    (c) => agora >= c.inicio && agora <= c.fim
  );
  if (emCurso) {
    return { ok: false, error: `já existe um ciclo avulso em andamento até ${emCurso.fim.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` };
  }

  const novo = await criarCicloAvulso({
    inicio: agora,
    fim: new Date(agora.getTime() + dur * 60_000),
    postsAlvo: alvo,
    criadoPor: usuario,
    motivo: "iniciado pelo quadro",
  });
  await auditar("ciclo.iniciar", `avulso de ${dur} min`);
  revalidatePath("/workflow");
  return { ok: true, fimISO: novo.fim.toISOString() };
}

/**
 * Em que posto o gestor por IA vai trabalhar, escolhido sem sair do quadro.
 *
 * A chave já existia, mas enterrada em /config, e o efeito dela aparece aqui:
 * é neste quadro que se vê um card parado esperando decisão. Quem percebe o
 * engarrafamento é quem deveria poder soltá-lo, no mesmo lugar e no mesmo
 * segundo, em vez de atravessar duas telas para achar uma caixinha.
 *
 * `auto_aprovar_no_prazo` continua sendo gravada em par com o modo: é a chave
 * que /config desenha e que o avaliador leu por meses. Duas verdades sobre a
 * mesma coisa divergindo é como a confiança no painel morre, então aqui elas
 * são escritas juntas, numa transação só de fato.
 */
export async function definirModoGestor(
  modo: ModoGestor
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  if (!(MODOS_GESTOR as readonly string[]).includes(modo)) {
    return { ok: false, error: "modo desconhecido" };
  }
  await setSettings({ gestor_modo: modo, auto_aprovar_no_prazo: modo === "auto" ? "on" : "off" });
  await auditar("gestor.modo", modo);
  revalidatePath("/workflow");
  revalidatePath("/config");
  return { ok: true };
}

/**
 * Aceitar o parecer do consultor: a recomendação dele vira a ação.
 *
 * Fica registrado quem aceitou, e não o gestor: a decisão é da pessoa que
 * clicou, mesmo tendo sido sugerida pela máquina. É isso que diferencia o
 * modo consultor do automático no histórico do card.
 */
export async function aceitarParecerAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const r = await aceitarParecer(id, usuario);
  if (r.ok) revalidatePath("/workflow");
  return r;
}

/** recusar guarda o porquê, quando houver: é como se descobre onde ele erra */
export async function recusarParecerAction(
  id: string,
  motivo?: string
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const r = await recusarParecer(id, usuario, motivo ?? null);
  if (r.ok) revalidatePath("/workflow");
  return r;
}

/**
 * Pedir o parecer agora, de um card só.
 *
 * O cron escreve pareceres dos cards cujo tempo já acabou, a cada 15 minutos.
 * Mas quem está olhando um card AGORA e quer uma segunda opinião não deveria
 * ter de esperar o prazo estourar para ouvi-la.
 */
export async function pedirParecerAction(postId: string): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const r = await escreverParecer(postId);
  if (r.ok) {
    await auditar("gestor.parecer", postId);
    revalidatePath("/workflow");
    return { ok: true };
  }
  return { ok: false, error: r.error };
}

/**
 * Escreve (ou reescreve) o roteiro deste card.
 *
 * Reescrever apaga os quadros já gerados, e é o comportamento certo: eles
 * ilustravam outro texto. A tela avisa antes.
 */
export async function escreverRoteiroAction(
  postId: string,
  segundos?: number
): Promise<{ ok: boolean; error?: string; cenas?: number }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const r = await escreverRoteiro(postId, segundos ? { segundos } : {});
  if (!r.ok) return { ok: false, error: r.error };
  await auditar("roteiro.escrever", `${postId}: ${r.cenas} cenas`);
  revalidatePath("/workflow/stories");
  return { ok: true, cenas: r.cenas };
}

/** gera o quadro de uma cena: a prova visual antes de gastar vídeo */
export async function gerarQuadroAction(cenaId: string): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const r = await gerarQuadroDaCena(cenaId);
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/workflow/stories");
  return { ok: true };
}

/** marca (ou desmarca) um quadro como conferido */
export async function conferirCenaAction(
  cenaId: string,
  aceita: boolean
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  await atualizarCena(cenaId, { aceita });
  revalidatePath("/workflow/stories");
  return { ok: true };
}

/** edita o texto de uma cena à mão: o roteiro do modelo é rascunho, não lei */
export async function editarCenaAction(
  cenaId: string,
  patch: { titulo?: string; cena?: string; narracao?: string; movimento?: string }
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  await atualizarCena(cenaId, patch);
  revalidatePath("/workflow/stories");
  return { ok: true };
}

/** encerra o ciclo avulso em andamento, voltando a valer o relógio agendado */
export async function encerrarCicloAvulso(): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  const agora = new Date();
  const emCurso = (await ciclosAvulsosRecentes(agora)).find((c) => agora >= c.inicio && agora <= c.fim);
  if (!emCurso) return { ok: false, error: "não há ciclo avulso em andamento" };
  await cancelarCicloAvulso(emCurso.id);
  await auditar("ciclo.encerrar", emCurso.id);
  revalidatePath("/workflow");
  return { ok: true };
}
