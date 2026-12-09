// O botão "ler o site" da tela da marca, exercido ao vivo.
//
//   DOSSIE_E2E=1 MARCA=itbooster DATABASE_URL=<url> \
//     npx vitest run src/server/dossie.e2e.test.ts
//
// Lê o site de verdade e gasta uma chamada de LLM, então fica fora do
// `npm test`. Existe porque `estudarSite` falha por motivos que nenhum teste
// de regra alcança: site que responde HTML vazio (React sem SSR), provedor de
// IA não configurado no banco, modelo que devolve JSON fora do formato. Em
// 09/12/2026 o dossiê da `itbooster` estava vazio com o botão pronto na tela
// havia semanas, e a pergunta "o botão está quebrado ou ninguém clicou?" só se
// responde chamando.
import { describe, it, expect } from "vitest";
import { sql } from "./db";
import { estudarSite } from "./dossie";
import { contextoDaMarca } from "./dossie";

const ligado = process.env.DOSSIE_E2E === "1";
const SLUG = process.env.MARCA ?? "itbooster";

describe.skipIf(!ligado)("estudar o site da marca, ao vivo", () => {
  it("lê o site e grava um dossiê aproveitável", async () => {
    const [b] = await sql<{ id: string; site_url: string | null }[]>`
      select id, site_url from brands where slug = ${SLUG}`;
    expect(b, `marca ${SLUG} não existe`).toBeTruthy();
    console.log("site:", b.site_url);

    const r = await estudarSite(b.id);
    if (!r.ok) {
      // falha com motivo é resultado legítimo da função; o teste reporta o
      // motivo em vez de esconder atrás de um expect genérico
      console.log("NAO DEU:", r.erro);
    }
    expect(r.ok, r.ok ? "" : r.erro).toBe(true);
    if (!r.ok) return;

    console.log("descricao:", r.dossie.descricao);
    console.log("oferta:", r.dossie.oferta.join(" | "));
    console.log("publico:", r.dossie.publico);
    console.log("diferenciais:", r.dossie.diferenciais.join(" | "));
    console.log("lacunas:", r.dossie.lacunas.join(" | ") || "(nenhuma)");

    // gravou no banco, e não só devolveu
    const [depois] = await sql<{ descricao: string | null; dossie: unknown; dossie_em: Date | null }[]>`
      select descricao, dossie, dossie_em from brands where id = ${b.id}`;
    expect(depois.descricao?.length ?? 0).toBeGreaterThan(30);
    expect(depois.dossie).toBeTruthy();
    expect(depois.dossie_em).toBeTruthy();

    // e o que importa para a pauta: o contexto deixou de ser magro. É este
    // valor que `gerarPelaCasa` usa para decidir se há matéria-prima.
    const contexto = contextoDaMarca({
      nome: SLUG,
      site_url: b.site_url,
      descricao: depois.descricao,
      dossie: r.dossie,
    });
    console.log("linhas de contexto para o gerador:", contexto.split("\n").length);
    expect(contexto.split("\n").length).toBeGreaterThan(2);
  }, 180_000);
});
