import { listAllBrands, updateBrand } from "./brands";
import { cacheAvatar } from "./media";
import { contaDaMarca } from "./planner";

const GRAPH = "https://graph.facebook.com/v21.0";

export type ResultadoFoto = { marca: string; estado: "atualizada" | "igual" | "sem_ig" | "falhou"; motivo?: string };

/**
 * Renova a foto de perfil das marcas a partir do Instagram.
 *
 * Duas regras nasceram do estrago de 2026: a foto só vai pro banco se a cópia
 * no R2 der certo (salvar a URL assinada do CDN é o que fazia o avatar morrer
 * semanas depois), e a foto antiga é preservada quando a renovação falha — um
 * retrato velho é melhor que um ícone quebrado.
 *
 * Não usa auth nem redirect, para servir tanto ao botão da tela de marcas
 * quanto ao cron diário de manutenção.
 */
export async function atualizarFotosDasMarcas(): Promise<{
  fotos: ResultadoFoto[];
  atualizadas: number;
  falhas: number;
}> {
  const brands = await listAllBrands();

  const fotos = await Promise.all(
    brands.map(async (b): Promise<ResultadoFoto> => {
      const acc = contaDaMarca(b);
      if (!acc) return { marca: b.slug, estado: "sem_ig" };
      try {
        const r = await fetch(`${GRAPH}/${acc.igUserId}?fields=profile_picture_url&access_token=${acc.token}`);
        const d = (await r.json()) as { profile_picture_url?: string; error?: { message?: string } };
        if (!d.profile_picture_url) {
          return { marca: b.slug, estado: "falhou", motivo: d.error?.message ?? `graph respondeu ${r.status}` };
        }
        const copia = await cacheAvatar(d.profile_picture_url, b.id);
        if (!copia.url) return { marca: b.slug, estado: "falhou", motivo: copia.erro };
        if (copia.url === b.ig_picture) return { marca: b.slug, estado: "igual" };
        await updateBrand(b.id, { ig_picture: copia.url });
        return { marca: b.slug, estado: "atualizada" };
      } catch (e) {
        return { marca: b.slug, estado: "falhou", motivo: e instanceof Error ? e.message : "erro" };
      }
    })
  );

  return {
    fotos,
    atualizadas: fotos.filter((f) => f.estado === "atualizada").length,
    falhas: fotos.filter((f) => f.estado === "falhou").length,
  };
}
