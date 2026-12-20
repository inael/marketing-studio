// Preenche a logo das marcas que estao sem imagem, usando o site da propria marca.
//
// Por que existe: a marca so ganhava avatar quando o Instagram era conectado,
// porque a foto vinha de la. As marcas que ainda nao publicam ficavam com um
// quadrado cinza em toda tela do estudio, e as que conectaram antes do cache de
// avatar tambem. O site da marca ja tem a identidade dela: o apple-touch-icon,
// quando existe, e a melhor fonte (180x180, fundo solido, feito para virar
// icone); o favicon serve de reserva.
//
// Nao sobrescreve logo que alguem ja enviou a mao: so mexe em quem esta sem
// nenhuma imagem, a menos que venha --forcar.
//
// Rode: node scripts/logo-do-site.mjs <arquivo .env com DATABASE_URL e R2_*> [--forcar] [--aplicar]
// Sem --aplicar ele so mostra o que faria.

import fs from "node:fs";
import postgres from "postgres";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const envPath = process.argv[2];
if (!envPath) {
  console.error("uso: node scripts/logo-do-site.mjs <arquivo .env> [--forcar] [--aplicar]");
  process.exit(1);
}
const forcar = process.argv.includes("--forcar");
const aplicar = process.argv.includes("--aplicar");

const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);

const sql = postgres(env.DATABASE_URL, { ssl: "prefer", max: 1 });
const s3 = new S3Client({
  region: "auto",
  endpoint: env.R2_ENDPOINT,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});

const UA = { "User-Agent": "Mozilla/5.0 (compatible; MarketingStudio/1.0)" };
const abs = (u, base) => {
  try {
    return new URL(u, base).href;
  } catch {
    return null;
  }
};

/** Candidatas a logo no HTML, da melhor para a pior. */
function candidatas(html, baseUrl) {
  const um = (re) => {
    const m = html.match(re);
    return m ? abs(m[1], baseUrl) : null;
  };
  return [
    um(/<link[^>]+rel=["'][^"']*apple-touch-icon[^"']*["'][^>]+href=["']([^"']+)/i),
    um(/<meta[^>]+property=["']og:logo["'][^>]+content=["']([^"']+)/i),
    um(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)/i),
    um(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)/i),
    abs("/apple-icon.png", baseUrl),
    abs("/icon.png", baseUrl),
    abs("/favicon.png", baseUrl),
  ].filter(Boolean);
}

/** Largura e altura de PNG/JPEG/GIF/WEBP, sem depender de biblioteca. */
function dimensoes(buf, mime) {
  try {
    if (mime.includes("png")) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (mime.includes("gif")) return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
    if (mime.includes("webp") && buf.slice(12, 16).toString() === "VP8X")
      return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (mime.includes("jpeg") || mime.includes("jpg")) {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) break;
        const marcador = buf[i + 1];
        const tam = buf.readUInt16BE(i + 2);
        if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador))
          return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + tam;
      }
    }
  } catch {
    /* formato que nao sabemos medir: segue sem dimensao */
  }
  return null;
}

async function baixarLogo(site) {
  const r = await fetch(site, { headers: UA, redirect: "follow" });
  if (!r.ok) return { erro: `o site respondeu ${r.status}` };
  const html = await r.text();
  const vistas = new Set();
  for (const url of candidatas(html, r.url)) {
    if (vistas.has(url)) continue;
    vistas.add(url);
    try {
      const img = await fetch(url, { headers: UA });
      if (!img.ok) continue;
      const mime = (img.headers.get("content-type") || "").split(";")[0];
      if (!mime.startsWith("image/")) continue;
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 400) continue; // favicon vazio de 1 pixel
      const dim = dimensoes(buf, mime);
      // SVG nao tem dimensao fixa e escala bem: vale sempre.
      if (dim && Math.min(dim.w, dim.h) < 64 && !mime.includes("svg")) continue;
      return { url, mime, buf, dim };
    } catch {
      /* tenta a proxima candidata */
    }
  }
  return { erro: "nenhuma imagem utilizavel no site" };
}

const marcas = await sql`
  select id, slug, nome, site_url, logo_url, ig_picture from brands
  where site_url is not null ${forcar ? sql`` : sql`and logo_url is null and ig_picture is null`}
  order by slug`;

if (marcas.length === 0) console.log("nenhuma marca para tratar.");

for (const b of marcas) {
  const r = await baixarLogo(b.site_url);
  if (r.erro) {
    console.log(`${b.slug.padEnd(13)} ${r.erro} (${b.site_url})`);
    continue;
  }
  const ext = r.mime.includes("svg")
    ? "svg"
    : r.mime.includes("png")
      ? "png"
      : r.mime.includes("webp")
        ? "webp"
        : "jpg";
  const tamanho = r.dim ? `${r.dim.w}x${r.dim.h}` : "vetor";
  if (!aplicar) {
    console.log(`${b.slug.padEnd(13)} usaria ${tamanho} ${r.mime}  ${r.url}`);
    continue;
  }
  const key = `avatars/${b.id}-${Date.now()}.${ext}`;
  await s3.send(
    new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, Body: r.buf, ContentType: r.mime }),
  );
  const publica = `${env.R2_PUBLIC_BASE}/${key}`;
  await sql`update brands set logo_url = ${publica} where id = ${b.id}`;
  console.log(`${b.slug.padEnd(13)} gravada ${tamanho} ${r.mime}  -> ${publica}`);
}

await sql.end();
// fetch com keep-alive segura o event loop depois do trabalho feito
process.exit(0);
