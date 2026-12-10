import { redirect } from "next/navigation";

// Os personagens agora moram dentro da ficha de cada marca (seção Influenciadores).
// Esta rota continua existindo para não quebrar links antigos.
export default function InfluencersPage() {
  redirect("/marcas");
}
