// Guarda de IA por marca: marca sem produção não gasta crédito de IA.
//
// Uma marca sem conta de Instagram conectada, ou sem horário de publicação,
// não tem para onde o conteúdo ir. Gerar legenda, pauta, imagem ou análise
// para ela é custo sem saída. Esta guarda usa a MESMA regra da trava de
// publicação (publicavel.ts), para que uma marca "pronta" aqui seja pronta
// em todo lugar.
//
// Quem chama decide o formato da resposta: rota responde 409 com a mensagem,
// função de servidor devolve { ok: false }. Automático (cron) já pula a marca
// antes de chamar a IA e não passa por aqui.

import { mensagemDePausa } from "./publicavel";
import { marcaPublicavel } from "./publicavel-db";

/**
 * Consulta a marca no banco e devolve a mensagem de pausa, ou null.
 * Sem marca informada (ex.: imagem avulsa) não há o que pausar: devolve null.
 */
export async function iaPausadaPara(brandId: string | null | undefined): Promise<string | null> {
  if (!brandId) return null;
  return mensagemDePausa(await marcaPublicavel(brandId));
}
