// Procura um caminho de geracao de imagem que use credencial que ja temos.
//
// A carteira da API da Higgsfield esta zerada e o usuario nao vai recarregar:
// ja paga a assinatura do app web. Este script pergunta ao proxy de texto que
// o estudio ja usa (LiteLLM) quais modelos ele expoe, para saber se algum
// gera imagem.
//
// Uso: node scripts/diag-modelos-imagem.mjs <DATABASE_URL>
import postgres from "postgres";

const [dbUrl] = process.argv.slice(2);
const sql = postgres(dbUrl, { ssl: false });
const linhas = await sql`select key, value from app_settings where key like '%_base_url' or key like '%_api_key' or key = 'ai_provider'`;
await sql.end();

const s = Object.fromEntries(linhas.map((l) => [l.key, l.value]));
console.log("provedor de texto ativo:", s.ai_provider || "(padrao usetokia)");

const provedores = [...new Set(Object.keys(s).filter((k) => k.endsWith("_base_url")).map((k) => k.replace("_base_url", "")))];

for (const p of provedores) {
  const base = s[`${p}_base_url`];
  const key = s[`${p}_api_key`];
  if (!base || !key) continue;
  console.log(`\n== ${p} (${base}) ==`);
  try {
    const r = await fetch(`${base.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!r.ok) {
      console.log(`  HTTP ${r.status}: ${(await r.text()).slice(0, 140)}`);
      continue;
    }
    const d = await r.json();
    const ids = (d.data ?? []).map((m) => m.id);
    console.log(`  ${ids.length} modelos`);
    const imagem = ids.filter((id) =>
      /image|imagen|dall|flux|banana|seedream|sdxl|stable|gpt-image|grok-2-image/i.test(id)
    );
    console.log(`  CANDIDATOS A IMAGEM: ${imagem.length ? imagem.join(", ") : "(nenhum)"}`);
  } catch (e) {
    console.log(`  falhou: ${e.message}`);
  }
}
