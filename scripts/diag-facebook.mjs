// Prova que o eco no Facebook funciona, SEM publicar nada no feed.
//
// Por que existe: ligar a publicação numa rede nova e descobrir no primeiro
// post real que falta permissão é caro — o post do Instagram já saiu, e o do
// Facebook não, e ninguém olha `publish_logs`. Este script exerce o caminho
// inteiro (token, Página, upload) usando `published=false`, que sobe a foto
// como rascunho invisível no feed, e em seguida a apaga.
//
// O que ele NÃO prova: que o post do feed fica bonito. Prova que a chamada
// passa, que é onde estão os erros de permissão e de token.
//
// Rode: node scripts/diag-facebook.mjs [--limpar-nao]

import postgres from "postgres";
import fs from "node:fs";

const G = "https://graph.facebook.com/v21.0";
const limpar = !process.argv.includes("--limpar-nao");

const envTxt = fs.readFileSync(process.env.USERPROFILE + "/.claude/credentials/services.env", "utf8");
const url =
  process.env.DATABASE_URL ??
  envTxt.split("\n").find((l) => l.startsWith("MARKETING_STUDIO_DATABASE_URL=")).split("=").slice(1).join("=").trim();
const sql = postgres(url);

async function graph(token, method, path, params = {}) {
  const usp = new URLSearchParams({ ...params, access_token: token });
  const comCorpo = method === "POST";
  const res = await fetch(comCorpo ? `${G}/${path}` : `${G}/${path}?${usp}`, {
    method,
    ...(comCorpo ? { body: usp } : {}),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(j.error ?? j).slice(0, 200)}`);
  return j;
}

const marcas = await sql`
  select slug, ig_token, fb_page_id, logo_url, ig_picture
  from brands where ig_token is not null order by slug`;

let ok = 0;
let falhas = 0;

/**
 * O Facebook recusa SVG com "Invalid parameter" (subcode 1366046), e a
 * mensagem não diz nada sobre formato — parece erro de permissão. Como
 * algumas marcas têm a logo em SVG, escolher a imagem de teste sem olhar o
 * tipo faz o diagnóstico acusar falha onde não há.
 */
async function imagemQueOFacebookAceita(candidatas) {
  for (const u of candidatas.filter(Boolean)) {
    try {
      const h = await fetch(u, { method: "HEAD" });
      const tipo = h.headers.get("content-type") ?? "";
      if (/image\/(jpeg|jpg|png|gif|webp)/.test(tipo)) return u;
    } catch {
      /* tenta a próxima */
    }
  }
  return null;
}

for (const m of marcas) {
  const imagem = await imagemQueOFacebookAceita([m.ig_picture, m.logo_url]);
  if (!imagem) {
    console.log(`${m.slug.padEnd(13)} PULADO: sem imagem em formato que o Facebook aceita`);
    continue;
  }
  try {
    let pageId = m.fb_page_id;
    if (!pageId) {
      const me = await graph(m.ig_token, "GET", "me", { fields: "id,name,category" });
      if (!me.category) throw new Error("token nao e de Pagina");
      pageId = me.id;
      await sql`update brands set fb_page_id = ${pageId} where slug = ${m.slug}`;
    }
    const foto = await graph(m.ig_token, "POST", `${pageId}/photos`, {
      url: imagem,
      published: "false",
    });
    let fim = "subiu como rascunho";
    if (limpar) {
      try {
        await graph(m.ig_token, "DELETE", foto.id);
        fim = "subiu e foi apagada";
      } catch (e) {
        // O app em modo desenvolvimento não tem a capability de apagar
        // (erro #3). A foto fica como rascunho NÃO PUBLICADO: não aparece
        // no feed, só na biblioteca de conteúdo da Página. Isso é sujeira,
        // não exposição — mas é bom saber que ficou.
        const semPermissao = String(e.message).includes("(#3)");
        fim = semPermissao
          ? `subiu; ficou como rascunho invisivel no feed (app sem permissao de apagar) id ${foto.id}`
          : `subiu, mas NAO apagou (${String(e.message).slice(0, 60)})`;
      }
    }
    console.log(`${m.slug.padEnd(13)} OK   pagina ${pageId} | ${fim}`);
    ok++;
  } catch (e) {
    console.log(`${m.slug.padEnd(13)} FALHA ${String(e.message).slice(0, 110)}`);
    falhas++;
  }
}

console.log(`\n${ok} marca(s) prontas para publicar no Facebook, ${falhas} com problema.`);
await sql.end();
process.exit(falhas > 0 ? 1 : 0);
