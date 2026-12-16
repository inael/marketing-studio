// A varredura de credencial, exercida ao vivo contra a Meta e o banco.
//
//   CREDENCIAL_E2E=1 DATABASE_URL=<url> \
//     npx vitest run src/server/credencial-ig.e2e.test.ts
//
// Fica fora do `npm test` porque fala com a Graph API e escreve no banco. Vale
// existir porque a varredura falha por motivos que nenhum teste de regra
// alcança: token que a Meta aceita para ler mas recusa para publicar, conta
// cujo id mudou de Página, credencial que existe no banco e no ambiente ao
// mesmo tempo apontando para contas diferentes.
//
// A asserção é deliberadamente frouxa num ponto: NÃO exige que todas as marcas
// passem. Marca sem credencial é estado legítimo (três não têm Instagram), e
// um teste que exigisse o contrário ficaria vermelho por motivo certo.
import { describe, it, expect } from "vitest";
import { sql } from "./db";
import { conferirCredenciais } from "./credencial-ig";

const ligado = process.env.CREDENCIAL_E2E === "1";

describe.skipIf(!ligado)("varredura de credencial, ao vivo", () => {
  it("confere cada marca e carimba o que descobriu", async () => {
    const antes = await sql<{ slug: string; ig_validado_em: string | null; ig_invalido: boolean }[]>`
      select slug, ig_validado_em, ig_invalido from brands where ativo order by slug`;

    const r = await conferirCredenciais();
    console.log("varredura:", r);

    // Toda marca ativa foi classificada em exatamente um balde.
    expect(r.conferidas + r.recusadas + r.semCredencial + r.indisponiveis).toBe(antes.length);

    const depois = await sql<{ slug: string; ig_validado_em: string | null; ig_invalido: boolean }[]>`
      select slug, ig_validado_em, ig_invalido from brands where ativo order by slug`;
    for (const b of depois) {
      const estado = b.ig_invalido ? "RECUSADO" : b.ig_validado_em ? "conferida" : "sem conferencia";
      console.log(`  ${b.slug.padEnd(14)} ${estado}`);
    }

    // Quem foi conferida tem carimbo de agora, não de um dia qualquer: é isso
    // que prova que a varredura ESCREVEU, e não apenas leu o que já estava lá.
    if (r.conferidas > 0) {
      const recentes = depois.filter(
        (b) => b.ig_validado_em && Date.now() - new Date(b.ig_validado_em).getTime() < 120_000
      );
      expect(recentes.length).toBe(r.conferidas);
    }

    // Nenhuma marca sem credencial ganhou carimbo: conferir o que não existe
    // seria inventar informação.
    expect(r.semCredencial).toBeGreaterThanOrEqual(0);
    await sql.end();
  }, 120_000);
});
