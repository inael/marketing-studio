// Diagnostico da chave de API da Higgsfield.
//
// A carteira da API (api.higgsfield.ai) e SEPARADA do credito do app web
// (higgsfield.ai) e dos modelos "365 Unlimited". Confundir as duas ja custou
// tempo: a tela do app web mostra saldo cheio enquanto a chave da API esta
// zerada, e vice-versa.
//
// Usa o /estimate, que e gratuito e autoritativo por conta: se ele responde, a
// chave e valida; o valor devolvido e o custo real por geracao NESTA conta.
//
// Uso: node scripts/diag-higgsfield.mjs <DATABASE_URL>
import postgres from "postgres";

const [dbUrl] = process.argv.slice(2);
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
console.log(`chave: ${cfg.higgsfield_api_key.length} caracteres (valor nao exibido)`);
console.log(`modelo configurado: ${cfg.higgsfield_model || "(padrao do codigo)"}`);

const MODELOS = [
  "higgsfield-ai/soul/v2/standard",
  "higgsfield-ai/soul/standard",
  // um dos "ilimitados" do app web, para provar que nao existe na API REST
  "higgsfield-ai/nano-banana",
];

const base = "https://api.higgsfield.ai";
for (const m of MODELOS) {
  try {
    const r = await fetch(`${base}/estimate/${m}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "hf-api-key": cfg.higgsfield_api_key,
        "hf-secret": cfg.higgsfield_api_secret,
      },
      body: JSON.stringify({ params: { prompt: "teste de custo" }, prompt: "teste de custo" }),
    });
    const txt = await r.text();
    console.log(`${m}\n   HTTP ${r.status} ${txt.slice(0, 160)}`);
  } catch (e) {
    console.log(`${m}\n   falha de rede: ${e.message}`);
  }
}
