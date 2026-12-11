"use server";

import { revalidatePath } from "next/cache";
import { moverEtapa, type AcaoEtapa, type ResultadoEtapa } from "@/server/workflow";
import { cancelarCicloAvulso, ciclosAvulsosRecentes, criarCicloAvulso } from "@/server/ciclos-db";
import { getCiclo, setSettings } from "@/server/settings";
import { auditar, usuarioAtual } from "@/server/permissoes";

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
 * Liga e desliga o gestor por IA sem sair do quadro.
 *
 * A chave já existia, mas enterrada em /config, e o efeito dela aparece aqui:
 * é neste quadro que se vê um card parado esperando decisão. Quem percebe o
 * engarrafamento é quem deveria poder soltá-lo, no mesmo lugar e no mesmo
 * segundo, em vez de atravessar duas telas para achar uma caixinha.
 *
 * Revalida /config junto porque a mesma verdade é desenhada lá: duas telas
 * mostrando valores diferentes da mesma chave é como a confiança no painel
 * morre.
 */
export async function definirGestorIA(ligado: boolean): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioAtual();
  if (!usuario) return { ok: false, error: "faça login de novo" };
  await setSettings({ auto_aprovar_no_prazo: ligado ? "on" : "off" });
  await auditar("gestor.chave", ligado ? "ligado" : "desligado");
  revalidatePath("/workflow");
  revalidatePath("/config");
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
