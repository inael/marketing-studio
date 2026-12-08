// Diagnostico da chave de API da Higgsfield.
//
// A carteira da API (api.higgsfield.ai) e SEPARADA do credito do app web
// (higgsfield.ai) e dos modelos "365 Unlimited". Confundir as duas ja custou
// tempo: a tela do app web mostra saldo cheio enquanto a chave da API pode
// estar zerada, e nenhuma das duas telas explica isso.
//
// A API nao tem endpoint de saldo (a referencia so expoe status, cancelar e
// excluir requisicao). O /estimate e o mais perto disso: e gratuito,
// autoritativo por conta, e prova que a chave e valida.
//
// Uso:
//   node scripts/diag-higgsfield.mjs <DATABASE_URL>          so o que e gratis
//   node scripts/diag-higgsfield.mjs <DATABASE_URL> --gerar  gera 1 imagem (paga)
import postgres from "postgres";

const [dbUrl, flag] = process.argv.slice(2);
const GERAR = flag === "--gerar";

const sql = postgres(dbUrl, { ssl: false });
const linhas = await sql`
  select key, value from app_settings
  where key in ('higgsfield_api_key','higgsfield_api_secret','higgsfield_model')`;
await sql.end();

const cfg = Object.fromEntries(linhas.map((l) => [l.key, l.value]));
if (!cfg.higgsfield_api_key || !cfg.higgsfield_api_secret) {
  console.log("A chave da API nao esta configurada em Config.");
  process.exit(0);
}

const MODELO = cfg.higgsfield_model || "higgsfield-ai/soul/v2/standard";
console.log(`chave: ${cfg.higgsfield_api_key.length} caracteres (valor nao exibido)`);
console.log(`modelo: ${MODELO}\n`);

// A documentacao oficial usa Authorization: Key id:secret. O codigo do app
// tambem manda hf-api-key/hf-secret em alguns pontos; os dois sao enviados
// para o diagnostico nao depender de qual deles a conta aceita.
const headers = {
  "Content-Type": "application/json",
  Accept: "application/json",
  Authorization: `Key ${cfg.higgsfield_api_key}:${cfg.higgsfield_api_secret}`,
  "hf-api-key": cfg.higgsfield_api_key,
  "hf-secret": cfg.higgsfield_api_secret,
};

const corpo = { prompt: "Editorial portrait in soft daylight" };

console.log("== custo por geracao nesta conta (gratuito) ==");
for (const m of [MODELO, "higgsfield-ai/soul/standard", "higgsfield-ai/nano-banana"]) {
  const r = await fetch(`https://api.higgsfield.ai/estimate/${m}`, {
    method: "POST",
    headers,
    body: JSON.stringify(corpo),
  });
  console.log(`  ${m}: HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
}

// O app envia para platform.higgsfield.ai; a documentacao diz
// api.higgsfield.ai. Vale saber se os dois respondem igual.
console.log("\n== qual host responde ==");
for (const host of ["https://api.higgsfield.ai", "https://platform.higgsfield.ai"]) {
  try {
    const r = await fetch(`${host}/estimate/${MODELO}`, {
      method: "POST",
      headers,
      body: JSON.stringify(corpo),
    });
    console.log(`  ${host}: HTTP ${r.status} ${(await r.text()).slice(0, 110)}`);
  } catch (e) {
    console.log(`  ${host}: falhou (${e.message})`);
  }
}

if (!GERAR) {
  console.log("\n(sem --gerar: nada foi cobrado)");
  process.exit(0);
}

console.log("\n== geracao de verdade (cobra) ==");
const sub = await fetch(`https://api.higgsfield.ai/${MODELO}`, {
  method: "POST",
  headers,
  body: JSON.stringify(corpo),
});
const d = await sub.json().catch(() => ({}));
if (!sub.ok) {
  console.log(`  submissao HTTP ${sub.status}: ${JSON.stringify(d).slice(0, 220)}`);
  process.exit(1);
}
console.log(`  aceita: ${d.status}, request ${d.request_id}`);

const limite = Date.now() + 90_000;
let estado = d.status;
while (d.status_url && estado !== "completed" && estado !== "failed" && Date.now() < limite) {
  await new Promise((r) => setTimeout(r, 3000));
  const s = await fetch(d.status_url, { headers });
  const j = await s.json().catch(() => ({}));
  estado = j.status;
  if (estado === "completed") {
    const url = j.images?.[0]?.url ?? j.results?.[0]?.url ?? "(sem url no payload)";
    console.log(`  PRONTA. HA SALDO NA API. url: ${String(url).slice(0, 90)}`);
    process.exit(0);
  }
  if (estado === "failed") {
    console.log(`  falhou: ${JSON.stringify(j).slice(0, 220)}`);
    process.exit(1);
  }
}
console.log(`  ainda ${estado} depois de 90s`);
