import { TelaCarregando } from "@/components/carregando";

// Fallback de rota do grupo (app): vale para qualquer tela daqui que demore a
// montar no servidor, sem precisar de um loading.tsx por pasta. É o caminho
// oficial do App Router para isto (node_modules/next/dist/docs/01-app/
// 03-api-reference/03-file-conventions/loading.md), e cobre também a navegação
// que não sai de um link do menu, como as abas do workflow.
export default function Loading() {
  return <TelaCarregando />;
}
