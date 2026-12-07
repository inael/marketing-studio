import { planejarLote } from "@/server/lote";
import { LoteTabela } from "./lote-tabela";

export const dynamic = "force-dynamic";

// D19: lote de agendamento. Distribui os rascunhos prontos em horarios livres da janela
// de cada marca e mostra o plano para revisar antes de agendar.
export default async function LotePage() {
  const { plano, semJanela } = await planejarLote();
  return <LoteTabela plano={plano} semJanela={semJanela} />;
}
