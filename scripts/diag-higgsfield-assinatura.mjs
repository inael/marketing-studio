// Diagnostico: a assinatura da Higgsfield (creditos do site) vista de dentro do servidor.
//
// A CLI oficial NAO usa a carteira da API (api.higgsfield.ai). Ela fala com o
// gateway do proprio site e autentica por Clerk OAuth 2.0 PKCE. Isso significa
// que a assinatura e alcancavel por HTTP comum, sem navegador, desde que se
// tenha o refresh_token que o login gravou.
//
// Este script prova isso, em quatro passos, sem gastar credito:
//   1. acha o credentials.json que `higgsfield auth login` escreveu
//   2. troca o refresh_token por um access_token no Clerk
//   3. consulta o saldo real da assinatura
//   4. lista os modelos, para ver se os "ilimitados" aparecem aqui
//
// Rode: node scripts/diag-higgsfield-assinatura.mjs
// Nada e impresso do token: so o formato e a validade.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const BASE = "https://fnf-api-gw.higgsfield.ai/fnf";
const CLERK = "https://clerk.higgsfield.ai/oauth/token";
// extraido do binario da CLI (vendor/hf.exe), ao lado da string "credentials.json"
const CLIENT_ID = "sRGCQJvvJkPrrtRj5gXwyIMviMKs44qj";

function acharCredenciais() {
  const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
  const candidatos = [
    join(appData, "higgsfield", "credentials.json"),
    join(appData, "higgsfield", "cli", "credentials.json"),
    join(homedir(), ".higgsfield", "credentials.json"),
    join(homedir(), ".config", "higgsfield", "credentials.json"),
  ];
  for (const c of candidatos) if (existsSync(c)) return c;
  return null;
}

const caminho = acharCredenciais();
if (!caminho) {
  console.log("1. credenciais: NAO encontradas.");
  console.log("   Rode `higgsfield auth login` e complete o sign-in no navegador.");
  console.log("   Procurei em:");
  console.log("     %APPDATA%/higgsfield/credentials.json");
  console.log("     ~/.higgsfield/credentials.json");
  process.exit(1);
}

const cred = JSON.parse(readFileSync(caminho, "utf8"));
console.log("1. credenciais: encontradas em", caminho);
console.log("   campos:", Object.keys(cred).join(", "));
const temRefresh = Boolean(cred.refresh_token ?? cred.refreshToken);
console.log("   refresh_token presente:", temRefresh ? "sim (e o que importa)" : "NAO");
if (cred.expires_in) console.log("   expires_in:", cred.expires_in, "segundos");

// 2. troca refresh -> access
let access = cred.access_token ?? cred.accessToken ?? null;
const refresh = cred.refresh_token ?? cred.refreshToken ?? null;

if (refresh) {
  const corpo = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: cred.client_id ?? cred.clientId ?? CLIENT_ID,
  });
  const r = await fetch(CLERK, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: corpo,
  });
  const txt = await r.text();
  console.log("\n2. refresh no Clerk:", r.status);
  if (r.ok) {
    const d = JSON.parse(txt);
    console.log("   campos devolvidos:", Object.keys(d).join(", "));
    console.log("   rotaciona o refresh_token:", d.refresh_token && d.refresh_token !== refresh ? "SIM (precisa regravar)" : "nao");
    console.log("   access_token valido por:", d.expires_in, "segundos");
    access = d.access_token ?? access;
  } else {
    console.log("   recusado:", txt.slice(0, 300));
    console.log("   (se foi client_id invalido, o chute do binario esta errado)");
  }
} else {
  console.log("\n2. refresh: pulado, sem refresh_token no arquivo");
}

if (!access) {
  console.log("\nSem access_token: nao da para seguir.");
  process.exit(1);
}

async function get(rota) {
  const r = await fetch(`${BASE}${rota}`, {
    headers: { Authorization: `Bearer ${access}`, Accept: "application/json" },
  });
  const t = await r.text();
  return { status: r.status, corpo: t };
}

// 3. saldo real da assinatura
const saldo = await get("/developer/v2alpha/account/balance");
console.log("\n3. saldo da assinatura:", saldo.status);
console.log("  ", saldo.corpo.slice(0, 400));

// 4. modelos: os ilimitados aparecem?
const tipos = await get("/developer/v2alpha/job_types");
console.log("\n4. job_types:", tipos.status);
if (tipos.status === 200) {
  try {
    const d = JSON.parse(tipos.corpo);
    const lista = Array.isArray(d) ? d : (d.items ?? d.job_types ?? d.data ?? []);
    const nomes = lista.map((x) => (typeof x === "string" ? x : x.name ?? x.id ?? x.slug)).filter(Boolean);
    console.log("   total:", nomes.length);
    const ilimitados = nomes.filter((n) => String(n).includes("unlimited"));
    console.log("   com 'unlimited':", ilimitados.length ? ilimitados.join(", ") : "nenhum");
    console.log("   amostra:", nomes.slice(0, 15).join(", "));
  } catch {
    console.log("  ", tipos.corpo.slice(0, 400));
  }
} else {
  console.log("  ", tipos.corpo.slice(0, 300));
}
