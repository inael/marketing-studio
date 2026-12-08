// Leva a credencial do Instagram de uma marca da variavel de ambiente para o
// banco (spec publicacao-ponta-a-ponta, tarefa 2.3).
//
// Enquanto o token mora so no Vercel, a marca depende de deploy para publicar e
// nao aparece como conectada para a trava da spec R2. Este script faz a
// travessia, uma marca por vez.
//
// Confere na Meta ANTES de gravar: token invalido gravado faria a marca parecer
// conectada e so falhar na hora de publicar, que e o pior momento para
// descobrir.
//
// Nunca imprime o token, so o tamanho, para provar que foi lido.
//
// Uso:
//   vercel env pull <arquivo> --environment production --yes
//   node scripts/migrar-credencial-ig.mjs <arquivo> <DATABASE_URL> <slug>
//   rm <arquivo>        # o arquivo tem segredo: apague depois
import fs from "node:fs";
import postgres from "postgres";

const [arqEnv, dbUrl, slug = "itbooster"] = process.argv.slice(2);
const PREFIXO = `META_${slug.toUpperCase()}`;

function ler(nome, txt) {
  const m = txt.match(new RegExp("^" + nome + "=(.*)$", "m"));
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

const txt = fs.readFileSync(arqEnv, "utf8");
const igId = ler(`${PREFIXO}_IG_USER_ID`, txt);
const token = ler(`${PREFIXO}_ACCESS_TOKEN`, txt);
if (!igId || !token) {
  console.error(`ERRO: ${PREFIXO}_IG_USER_ID / _ACCESS_TOKEN nao encontradas em ${arqEnv}`);
  process.exit(1);
}
console.log(`IG_USER_ID: ${igId} | token: ${token.length} caracteres (valor nao exibido)`);

const api = "https://graph.facebook.com/v21.0/";
const resp = await fetch(`${api}${igId}?fields=username,followers_count&access_token=${encodeURIComponent(token)}`);
const j = await resp.json();
if (!resp.ok || j.error) {
  console.error("TOKEN RECUSADO PELA META:", j.error?.message ?? `HTTP ${resp.status}`);
  console.error("Nada foi gravado no banco.");
  process.exit(2);
}
console.log(`Meta confirmou: @${j.username} | seguidores: ${j.followers_count}`);

const sql = postgres(dbUrl, { ssl: false });
try {
  const up = await sql`
    update brands set ig_user_id = ${igId}, ig_token = ${token}
    where slug = ${slug} returning nome`;
  if (!up.length) {
    console.error(`ERRO: marca ${slug} nao encontrada`);
    process.exit(3);
  }
  console.log(`Gravado no banco para: ${up[0].nome}`);
} finally {
  await sql.end();
}
