import { redirect } from "next/navigation";

// As contas agora ficam no topo de Marcas. Esta rota continua existindo para não quebrar links antigos.
export default function ContasPage() {
  redirect("/marcas");
}
