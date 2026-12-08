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

  // O teste que responde "isso so funciona na minha maquina?": NAO.
  //
  // Finge que o access_token do banco venceu e pede o saldo. Para passar, o
  // servidor tem de renovar sozinho contra o Clerk usando o refresh_token
  // GRAVADO NO BANCO, sem navegador e sem o credentials.json da CLI. E
  // exatamente o que o cron das tres da manha faz na Vercel.
  it("renova sozinho a partir do banco, sem o arquivo da CLI", async () => {
    const { sql } = await import("./db");
    const [antes] = await sql<{ value: string }[]>`
      select value from app_settings where key = 'higgsfield_oauth'`;
    expect(antes?.value).toBeTruthy();

    const cred = JSON.parse(antes.value);
    const refreshAntigo = cred.refresh_token;
    // vencido um minuto atras: forca o caminho de renovacao
    cred.expira_em = new Date(Date.now() - 60_000).toISOString();
    await sql`update app_settings set value = ${JSON.stringify(cred)} where key = 'higgsfield_oauth'`;

    const s = await saldoDaAssinatura();
    console.log("apos renovar do banco:", s.resumo);
    expect(s.precisaLogin).toBe(false);
    expect(s.creditos).toBeGreaterThan(0);

    // e o token novo ficou gravado, senao a proxima chamada repetiria o trabalho
    const [depois] = await sql<{ value: string }[]>`
      select value from app_settings where key = 'higgsfield_oauth'`;
    const nova = JSON.parse(depois.value);
    expect(nova.access_token).toBeTruthy();
    expect(new Date(nova.expira_em).getTime()).toBeGreaterThan(Date.now());
    console.log(
      "refresh rotacionado:",
      nova.refresh_token !== refreshAntigo ? "sim (o do banco e o valido agora)" : "nao",
    );
    // NAO fechar a conexao aqui: `sql` e singleton do app, e encerra-la
    // derrubaria os testes seguintes (o de geracao passou a dizer "assinatura
    // nao conectada" por isso, e nao por falha de produto).
  }, 120_000);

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
