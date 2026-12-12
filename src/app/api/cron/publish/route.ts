import { NextResponse, type NextRequest } from "next/server";
import { rodarJob } from "@/server/publicacao-job";
import { avaliarCardsVencidos } from "@/server/avaliador";
import { opinarSobreCardsVencidos } from "@/server/gestor";
import { rodarJobsPendentes } from "@/server/fila";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300; // pode publicar reel/story (video, lento)

// B11: job a cada 15 min. Protegido por CRON_SECRET (a Vercel envia Authorization: Bearer <CRON_SECRET>).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Primeiro o gestor por IA decide os cards cujo tempo acabou, depois o job
  // publica: nessa ordem, um card que acabou de ser aprovado já sai na mesma
  // rodada, em vez de esperar os próximos 15 minutos.
  const avaliacao = await avaliarCardsVencidos();
  // No modo consultor é esta ronda que trabalha: o gestor escreve o parecer dos
  // cards cujo tempo acabou e deixa a decisão para uma pessoa. As duas chamadas
  // ficam lado a lado porque cada uma só roda no seu modo — chamar as duas é
  // mais honesto que um `if` aqui que repetiria a leitura da config.
  const consultoria = await opinarSobreCardsVencidos();
  // Os agentes trabalham antes de o job publicar: a legenda escrita agora
  // entra na mesma rodada. O limite existe porque cada job é uma chamada de
  // LLM, e o cron tem 300s para tudo, publicação incluída.
  const fila = await rodarJobsPendentes(5);
  const job = await rodarJob();
  return NextResponse.json({ ...job, avaliacao, consultoria, fila });
}
