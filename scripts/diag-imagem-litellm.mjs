// Prova de ponta a ponta: gerar imagem pelo proxy de texto e guardar no R2.
//
// A carteira da API da Higgsfield esta zerada e nao sera recarregada: a
// assinatura do app web ja esta paga e nao abastece aquela chave. O proxy que
// o estudio ja usa para texto expoe modelos de imagem pela rota padrao
// /images/generations, com credencial que ja funciona.
//
// Uso: node scripts/diag-imagem-litellm.mjs <DATABASE_URL> [modelo]
import postgres from "postgres";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const [dbUrl, modeloArg] = process.argv.slice(2);
const sql = postgres(dbUrl, { ssl: false });
const linhas = await sql`
  select key, value from app_settings
  where key in ('ai_provider','litellm_base_url','litellm_api_key','imagem_modelo')`;
await sql.end();
const s = Object.fromEntries(linhas.map((l) => [l.key, l.value]));

const base = (s.litellm_base_url || "").replace(/\/$/, "");
const key = s.litellm_api_key;
if (!base || !key) {
  console.log("litellm nao configurado em Config");
  process.exit(1);
}

const modelo = modeloArg || s.imagem_modelo || "openrouter/google/gemini-2.5-flash-image";
const PROMPT =
  "Mesa de escritorio com notebook aberto mostrando um painel de metricas, luz natural de janela, foto realista, sem texto na imagem";

console.log(`modelo: ${modelo}`);
const t0 = Date.now();
const r = await fetch(`${base}/images/generations`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
  body: JSON.stringify({ model: modelo, prompt: PROMPT, n: 1, size: "1024x1024" }),
});
const d = await r.json().catch(() => ({}));
if (!r.ok) {
  console.log(`HTTP ${r.status}: ${JSON.stringify(d).slice(0, 200)}`);
  process.exit(1);
}

const item = d.data?.[0];
const bytes = item?.b64_json
  ? Buffer.from(item.b64_json, "base64")
  : item?.url
    ? Buffer.from(await (await fetch(item.url)).arrayBuffer())
    : null;
if (!bytes) {
  console.log("resposta sem imagem utilizavel");
  process.exit(1);
}
console.log(`imagem gerada em ${((Date.now() - t0) / 1000).toFixed(1)}s, ${(bytes.length / 1024).toFixed(0)} KB`);

if (!process.env.R2_BUCKET || !process.env.R2_PUBLIC_BASE) {
  console.log("(sem credenciais do R2 no ambiente: upload nao testado)");
  process.exit(0);
}
const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});
const chave = `diag/${Date.now()}.png`;
await s3.send(
  new PutObjectCommand({
    Bucket: process.env.R2_BUCKET,
    Key: chave,
    Body: bytes,
    ContentType: "image/png",
  })
);
console.log(`guardada em ${process.env.R2_PUBLIC_BASE}/${chave}`);
