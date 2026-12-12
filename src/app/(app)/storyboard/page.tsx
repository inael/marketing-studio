import { redirect } from "next/navigation";

/**
 * O storyboard não é mais uma tela: é parte do card de stories.
 *
 * Aqui se escrevia a ideia, geravam-se as cenas e saía um vídeo que entrava no
 * sistema como um post qualquer. O roteiro morria com a aba, então não havia
 * como aprovar o roteiro antes de gastar geração de vídeo nem devolver uma cena
 * específica. Agora as cenas pertencem ao post, e o quadro de stories tem as
 * etapas que a produção de vídeo tem de verdade.
 *
 * A rota continua respondendo em vez de dar 404: link antigo, favorito e
 * histórico do navegador levam ao lugar onde o trabalho passou a morar.
 */
export default function StoryboardPage() {
  redirect("/workflow/stories");
}
