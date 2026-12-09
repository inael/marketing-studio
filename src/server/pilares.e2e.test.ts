// Os pilares da marca, no banco real, sem chamar LLM.
//
//   PILARES_E2E=1 MARCA=itbooster DATABASE_URL=<url> \
//     npx vitest run src/server/pilares.e2e.test.ts
//
// Duas coisas que só o banco responde: a semeadura de fato grava (a tabela
// `brand_pilares` ficou meses inacessível por dono errado, e o `catch` de
// `pilaresDaMarca` engolia a falha devolvendo o padrão em memória, o que faz
// tudo parecer certo em tela), e a distribuição das vagas usa o que está
// gravado, não a constante do código.
import { describe, it, expect } from "vitest";
import { sql } from "./db";
import { pilaresDaMarca } from "./pilares-db";
import { distribuir, MAX_PILARES } from "./pilares";

const ligado = process.env.PILARES_E2E === "1";
const SLUG = process.env.MARCA ?? "itbooster";

describe.skipIf(!ligado)("pilares no banco real", () => {
  it("semeia de verdade e distribui as vagas pelo peso", async () => {
    const [b] = await sql<{ id: string }[]>`select id from brands where slug = ${SLUG}`;
    expect(b, `marca ${SLUG} não existe`).toBeTruthy();

    const pilares = await pilaresDaMarca(b.id);
    console.log("pilares:", pilares.map((p) => `${p.chave}(${p.tipo}, peso ${p.peso})`).join(", "));

    // Esta é a asserção que importa: o que voltou tem de ESTAR no banco. Se a
    // semeadura falhar, `pilaresDaMarca` devolve PILARES_PADRAO do mesmo jeito
    // e a lista acima fica idêntica, então conferir a lista não prova nada.
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from brand_pilares where brand_id = ${b.id}`;
    console.log("gravados no banco:", n);
    expect(n).toBe(pilares.length);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(MAX_PILARES);

    const vagas = distribuir(pilares, 3);
    console.log("vagas para meta 3:", vagas.map((v) => `${v.pilar.chave}=${v.vagas}`).join(" "));
    expect(vagas.reduce((s, v) => s + v.vagas, 0)).toBe(3);

    // o pilar de maior peso nunca pode receber menos que o de menor peso
    const porPeso = [...vagas].sort((x, y) => y.pilar.peso - x.pilar.peso);
    expect(porPeso[0].vagas).toBeGreaterThanOrEqual(porPeso[porPeso.length - 1].vagas);
  }, 60_000);
});
