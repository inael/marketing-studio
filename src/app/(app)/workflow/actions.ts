"use server";

import { revalidatePath } from "next/cache";
import { moverEtapa, type AcaoEtapa, type ResultadoEtapa } from "@/server/workflow";

// Botões do quadro: avançar, aprovar ou devolver (com motivo) a etapa do post.
export async function moverEtapaAction(id: string, acao: AcaoEtapa, motivo?: string): Promise<ResultadoEtapa> {
  const r = await moverEtapa(id, acao, motivo ?? null);
  if (r.ok) revalidatePath("/workflow");
  return r;
}
