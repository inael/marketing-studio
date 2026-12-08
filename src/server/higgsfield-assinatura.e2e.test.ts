// Prova ao vivo: a assinatura da Higgsfield gera arte com a credencial do
// BANCO, sem navegador. Gasta crédito de verdade, então não roda no `npm test`.
//
// Para rodar:
//   HF_E2E=1 DATABASE_URL=<url> npx vitest run src/server/higgsfield-assinatura.e2e.test.ts
//
// Existe porque o resto da suíte testa regras puras, e o que mais podia quebrar
// aqui não é regra: é o acordo com um serviço de fora (nome do job_type,
// cabeçalho de workspace, formato do job, onde a URL aparece). Isso só se
// verifica chamando.
import { describe, it, expect } from "vitest";
import { saldoDaAssinatura, gerarPelaAssinatura } from "./higgsfield-assinatura";
import { MODELO_IMAGEM_PADRAO } from "./imagem";

const ligado = process.env.HF_E2E === "1";

describe.skipIf(!ligado)("assinatura Higgsfield, ao vivo", () => {
  it("lê o saldo do plano", async () => {
    const s = await saldoDaAssinatura();
    console.log("saldo:", s.resumo);
    expect(s.precisaLogin).toBe(false);
    expect(s.creditos).toBeGreaterThan(0);
  }, 60_000);

  it("gera uma imagem e devolve a URL", async () => {
    const r = await gerarPelaAssinatura(MODELO_IMAGEM_PADRAO, {
      prompt: "uma xicara de cafe sobre mesa de madeira, luz natural de manha",
      aspect_ratio: "1:1",
      resolution: "1k",
    });
    console.log("resultado:", r.ok ? r.urls[0]?.slice(0, 90) : r.erro);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.urls[0]).toMatch(/^https?:\/\//);
  }, 240_000);
});
