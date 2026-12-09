// O cron da manhã inteiro, ao vivo: pauta por pilar, dossiê e arte com teto.
//
//   PLANO_E2E=1 DATABASE_URL=<url> npx vitest run src/server/automation.e2e.test.ts
//
// Gasta LLM e crédito de imagem de verdade, então fica fora do `npm test`.
//
// É o teste que responde "o estúdio roda sozinho?". Nenhuma regra pura alcança
// isso: o que pode quebrar é a costura entre sete peças que até hoje nunca
// tinham sido chamadas juntas (trava de publicável, pilares, dossiê, planner,
// orçamento, Higgsfield, R2).
import { describe, it, expect } from "vitest";
import { sql } from "./db";
import { planMorning } from "./automation";

const ligado = process.env.PLANO_E2E === "1";

describe.skipIf(!ligado)("cron da manhã, ao vivo", () => {
  it("gera pauta pelos pilares e arte dentro do teto", async () => {
    const [{ n: antes }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts where status = 'draft' and deleted_at is null`;

    const r = await planMorning();
    console.log(JSON.stringify(r, null, 2));
    expect(r.ok).toBe(true);
    expect(r.skipped, `cron pulou: ${r.skipped}`).toBeUndefined();

    // Marca bloqueada tem de aparecer como bloqueada, e não sumir: o silêncio
    // sobre uma marca travada foi o que deixou quatro meses de geração passar
    // sem ninguém notar.
    const linhas = (r.brands ?? []) as Record<string, unknown>[];
    expect(linhas.length).toBeGreaterThan(0);
    const bloqueadas = linhas.filter((l) => l.bloqueado);
    const geraram = linhas.filter((l) => typeof l.drafts === "number" && (l.drafts as number) > 0);
    console.log(`marcas: ${geraram.length} geraram, ${bloqueadas.length} bloqueadas`);
    expect(geraram.length).toBeGreaterThan(0);

    const [{ n: depois }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts where status = 'draft' and deleted_at is null`;
    expect(depois).toBeGreaterThan(antes);

    // O que foi criado agora: pilar gravado, e arte onde o orçamento alcançou.
    const novos = await sql<{ pilar: string | null; midias: number; prompt: string | null }[]>`
      select pilar, coalesce(cardinality(media), 0) as midias, imagem_prompt as prompt
      from posts where status = 'draft' and deleted_at is null
        and created_at > now() - interval '10 minutes'
      order by created_at`;
    console.log("novos:", novos.map((p) => `${p.pilar ?? "sem pilar"}/${p.midias} midia`).join("  "));

    // 1. todo post novo sabe de qual pilar veio
    expect(novos.length).toBeGreaterThan(0);
    for (const p of novos) expect(p.pilar, "post criado sem pilar").toBeTruthy();

    // 2. o prompt de imagem do analista deixou de ser jogado fora
    expect(novos.some((p) => (p.prompt ?? "").length > 10)).toBe(true);

    // 3. a arte automática encostou em pelo menos um, e o gasto respeitou o
    //    teto de 20 créditos, ou seja, no máximo 10 imagens na execução
    const comArte = novos.filter((p) => p.midias > 0);
    console.log(`com arte: ${comArte.length} de ${novos.length}`);
    expect(comArte.length).toBeGreaterThan(0);
    expect(comArte.length).toBeLessThanOrEqual(10);
  }, 600_000);
});
