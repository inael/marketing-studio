import { Quadro } from "./quadro";

export const dynamic = "force-dynamic";

/**
 * O quadro do feed: imagem e carrossel.
 *
 * O quadro de stories vive em /workflow/stories, com as etapas que a produção
 * de vídeo tem de verdade. São dois menus porque são duas operações, e um
 * quadro misturando as duas tinha de chamar de "Redação" a etapa que escreve
 * roteiro e de "Design" a que grava cena.
 */
export default function WorkflowFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ marca?: string; trilha?: string; dep?: string }>;
}) {
  return <Quadro formato="feed" searchParams={searchParams} />;
}
