import { sql } from "./db";
import { ETAPAS, type Etapa } from "./etapas";
import { getCiclo, getSettings } from "./settings";
import { moverEtapa, esperaHumano } from "./workflow";
import { prazoDoCard } from "./ciclo";
import { algumaDecisaoEm, modoDaEtapa } from "./gestor-modo";

export type Avaliado = { post: string; etapa: Etapa; acao: "aprovado" | "avancado" | "erro"; detalhe?: string };

/**
 * O gestor por IA olhando o relógio de cada card.
 *
 * Modelo de tempo por card: cada etapa dá X minutos contados da chegada do
 * post nela (config em /config). Vencido o tempo e sem ninguém ter decidido, o
 * gestor decide no lugar — é o que faz o ciclo fechar sozinho em vez de
 * depender de alguém estar na tela.
 *
 * Duas escolhas que valem explicação:
 *
 * - Só avança, nunca devolve. Reprovar exige um motivo escrito, e um motivo
 *   inventado pela máquina ("não atende aos critérios") não ajuda ninguém a
 *   corrigir. Quando o automático não pode decidir, o card fica parado e
 *   aparece atrasado no quadro, que é um sinal honesto.
 *
 * - Respeita o mesmo `moverEtapa` das pessoas, com as mesmas travas (arte
 *   obrigatória antes de ficar pronta, por exemplo). Um atalho aqui criaria
 *   um segundo caminho de verdade, e os dois divergiriam na primeira regra
 *   nova.
 */
export async function avaliarCardsVencidos(
  agora = new Date()
): Promise<{ ok: boolean; skipped?: string; avaliados: Avaliado[] }> {
  const settings = await getSettings();
  // Só o modo automático age. No modo consultor o gestor escreve o parecer e
  // deixa o card parado (ver `opinarSobreCardsVencidos`): se ele também
  // mexesse, o parecer chegaria depois do fato e não haveria o que julgar.
  //
  // A pergunta é por decisão, não pelo gestor inteiro: desligar a publicação
  // automática não pode parar a redação junto. Aqui só se confere se ALGUMA
  // etapa está no automático, para não varrer 200 cards à toa; o posto de
  // cada card é conferido abaixo, na etapa dele.
  if (!algumaDecisaoEm(settings, "auto")) {
    return { ok: true, skipped: "nenhuma decisão no automático", avaliados: [] };
  }
  const ciclo = await getCiclo(settings);
  if (!ciclo.ativo) return { ok: true, skipped: "ciclo desligado", avaliados: [] };

  const abertos = await sql<{ id: string; etapa: string; etapa_desde: string | null }[]>`
    select id, etapa, etapa_desde from posts
    where status = 'draft' and deleted_at is null and etapa_desde is not null
      and etapa is not null and etapa <> 'pronta'
    order by etapa_desde
    limit 200`;

  const avaliados: Avaliado[] = [];
  for (const linha of abertos) {
    const etapa = linha.etapa as Etapa;
    if (!(ETAPAS as readonly string[]).includes(etapa)) continue;

    // o posto vale por etapa: o card de uma etapa no consultor ou desligada
    // segue parado, mesmo com o relógio estourado
    if (modoDaEtapa(settings, etapa) !== "auto") continue;

    const prazo = prazoDoCard(etapa, linha.etapa_desde, ciclo, agora);
    if (!prazo || prazo.estado !== "estourado") continue;

    const acao = esperaHumano(etapa) ? "aprovar" : "avancar";
    const r = await moverEtapa(linha.id, acao, null, true);
    avaliados.push(
      r.ok
        ? { post: linha.id, etapa, acao: acao === "aprovar" ? "aprovado" : "avancado" }
        : { post: linha.id, etapa, acao: "erro", detalhe: r.error }
    );
  }

  return { ok: true, avaliados };
}
