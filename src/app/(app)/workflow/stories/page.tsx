import { Quadro } from "../quadro";

export const dynamic = "force-dynamic";

/**
 * O quadro de stories e reels.
 *
 * O caminho é o da produção de vídeo: a ideia é quebrada em cenas (Roteiro),
 * cada cena ganha um quadro (Storyboard), a aprovação olha os quadros, e só
 * então as cenas viram vídeo. O storyboard é a prova — é ali que se decide se
 * vale gastar geração, em vez de descobrir depois que a sequência não fecha.
 */
export default function WorkflowStoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ marca?: string; trilha?: string; dep?: string }>;
}) {
  return <Quadro formato="stories" searchParams={searchParams} />;
}
