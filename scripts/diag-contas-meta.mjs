// Diagnostico: que contas do Instagram os tokens que ja temos enxergam.
//
// Existe para responder uma pergunta barata antes de qualquer trabalho de
// OAuth: as marcas que faltam conectar ja estao ao alcance de um token que o
// banco guarda? Se a mesma pessoa administra a pagina da marca nova, a conta
// aparece aqui e a conexao vira um update, nao um login.
//
// Nenhum token e impresso. So nome, id e username das contas visiveis.
//
// Rode: node scripts/diag-contas-meta.mjs <DATABASE_URL>

import postgres from "postgres";

const url = process.argv[2] ?? process.env.DATABASE_URL;
if (!url) {
  console.error("uso: node scripts/diag-contas-meta.mjs <DATABASE_URL>");
  process.exit(1);
}
const sql = postgres(url, { ssl: "prefer", max: 1 });
const API = "https://graph.facebook.com/v21.0";

async function chamar(caminho, token, params = {}) {
  const q = new URLSearchParams({ ...params, access_token: token });
  const r = await fetch(`${API}/${caminho}?${q}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    // a mensagem da Meta pode ecoar o token; corta antes de qualquer saida
    const m = j?.error?.message ?? `HTTP ${r.status}`;
    throw new Error(String(m).replace(/[A-Za-z0-9_-]{40,}/g, "<token>"));
  }
  return j;
}

const marcas = await sql`
  select slug, ig_user_id, ig_token from brands where ig_token is not null order by slug`;
const faltam = await sql`
  select slug, nome from brands where ig_token is null order by slug`;

console.log(`marcas conectadas: ${marcas.length} | sem credencial: ${faltam.map((f) => f.slug).join(", ") || "nenhuma"}`);

// Toda conta vista por qualquer token, para cruzar com as marcas que faltam.
const vistas = new Map();

for (const m of marcas) {
  const linha = [`\n[${m.slug}]`];
  try {
    const eu = await chamar("me", m.ig_token, { fields: "id,name" });
    linha.push(`  token de: ${eu.name ?? "?"} (${eu.id})`);
  } catch (e) {
    linha.push(`  /me falhou: ${e.message}`);
  }
  try {
    const contas = await chamar("me/accounts", m.ig_token, {
      fields: "name,instagram_business_account{id,username}",
      limit: "100",
    });
    const paginas = contas.data ?? [];
    linha.push(`  paginas que administra: ${paginas.length}`);
    for (const p of paginas) {
      const ig = p.instagram_business_account;
      linha.push(`    - ${p.name}${ig ? ` -> IG @${ig.username} (${ig.id})` : " (sem Instagram vinculado)"}`);
      if (ig) vistas.set(ig.id, { username: ig.username, pagina: p.name, via: m.slug });
    }
  } catch (e) {
    linha.push(`  /me/accounts falhou: ${e.message}`);
  }
  console.log(linha.join("\n"));
}

console.log("\n--- contas de Instagram ao alcance de algum token ---");
if (!vistas.size) console.log("(nenhuma: os tokens sao de pagina, nao de usuario)");
for (const [id, v] of vistas) console.log(`@${v.username} (${id}) via pagina "${v.pagina}", token da ${v.via}`);

console.log("\n--- marcas que faltam ---");
for (const f of faltam) console.log(`${f.slug} (${f.nome}): procure acima uma conta que seja dela`);

await sql.end();
