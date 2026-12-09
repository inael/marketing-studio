// Limpeza de rascunho antigo, feita pela função de produção e medida no banco.
//
// Não roda no `npm test`: escreve no banco real. Para rodar:
//   LIMPEZA_E2E=1 ANTES_DE=2026-12-07 DATABASE_URL=<url> \
//     npx vitest run src/server/posts.limpeza.e2e.test.ts
//
// Por que um teste e não um script: o arquivamento é a primeira coisa que mexe
// em 800 linhas de uma vez, e o que importa provar não é "rodou", é o que ficou
// intacto. Script imprime; teste afirma. As três asserções abaixo são as que
// eu não saberia defender só olhando o retorno: nada com mídia foi tocado,
// nada recente foi tocado, e a contagem caiu exatamente o que foi prometido.
import { describe, it, expect } from "vitest";
import { sql } from "./db";
import { arquivarRascunhosAntesDe, contarRascunhosArquivaveis } from "./posts";

const ligado = process.env.LIMPEZA_E2E === "1";
const ANTES_DE = process.env.ANTES_DE ?? "2026-12-07";

describe.skipIf(!ligado)("arquivar rascunhos antigos, no banco real", () => {
  it("arquiva o que prometeu e não encosta no resto", async () => {
    const [{ n: draftsAntes }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts where status = 'draft' and deleted_at is null`;
    const [{ n: comMidiaAntes }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts
      where status = 'draft' and deleted_at is null and media is not null and cardinality(media) > 0`;
    const [{ n: recentesAntes }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts
      where status = 'draft' and deleted_at is null and created_at >= ${ANTES_DE}`;

    const previsto = await contarRascunhosArquivaveis(ANTES_DE);
    console.log(`rascunhos: ${draftsAntes} no total, ${previsto} arquivaveis antes de ${ANTES_DE}`);

    const feitos = await arquivarRascunhosAntesDe(ANTES_DE, { quem: "limpeza-09-12-2026" });
    console.log(`arquivados: ${feitos}`);

    // 1. a conta fecha: a contagem prévia é a verdade, não uma estimativa
    expect(feitos).toBe(previsto);

    const [{ n: draftsDepois }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts where status = 'draft' and deleted_at is null`;
    expect(draftsDepois).toBe(draftsAntes - feitos);

    // 2. rascunho COM mídia é trabalho que alguém já pagou: não se arquiva
    const [{ n: comMidiaDepois }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts
      where status = 'draft' and deleted_at is null and media is not null and cardinality(media) > 0`;
    expect(comMidiaDepois).toBe(comMidiaAntes);

    // 3. a pauta desta semana continua de pé
    const [{ n: recentesDepois }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts
      where status = 'draft' and deleted_at is null and created_at >= ${ANTES_DE}`;
    expect(recentesDepois).toBe(recentesAntes);

    // 4. e o arquivado ficou rastreável, não virou órfão
    const [{ n: carimbados }] = await sql<{ n: number }[]>`
      select count(*)::int as n from posts
      where status = 'archived' and arquivado_em is not null and arquivado_por is not null`;
    expect(carimbados).toBeGreaterThanOrEqual(feitos);

    // segunda passada não acha mais nada: a operação é idempotente
    expect(await contarRascunhosArquivaveis(ANTES_DE)).toBe(0);
  }, 120_000);
});
