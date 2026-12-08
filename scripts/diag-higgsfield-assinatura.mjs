// Diagnostico: a assinatura da Higgsfield vista de dentro do servidor.
//
// A CLI oficial NAO usa a carteira de API (api.higgsfield.ai). Ela fala com o
// gateway do proprio site e autentica por Clerk OAuth 2.0 PKCE. Logo a
// assinatura e alcancavel por HTTP comum, sem navegador, desde que se tenha o
// refresh_token que o login gravou.
//
// CUIDADO QUE ESTE SCRIPT APRENDEU NA PRATICA (08/12/2026): o Clerk ROTACIONA
// o refresh_token e mata o anterior. A primeira versao daqui renovava sempre,
// e assim queimou o token do arquivo da CLI, que passou a pedir login de novo
// sem motivo aparente. Agora:
//   - usa o access_token do arquivo enquanto ele valer;
//   - se renovar, DEVOLVE o token novo ao arquivo.
// Diagnostico que estraga o que estava bom nao e diagnostico.
//
// Rode: node scripts/diag-higgsfield-assinatura.mjs
// Nada do token e impresso, so o tamanho e a validade.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const BASE = "https://fnf-api-gw.higgsfield.ai/fnf";
const CLERK = "https://clerk.higgsfield.ai/oauth/token";
// do sign-in.html que a propria CLI gera (16 caracteres; no binario ele
// aparece colado ao client_id de dev, o que rendeu um chute errado antes)
const CLIENT_ID = "sRGCQJvvJkPrrtRj";

function acharCredenciais() {
  const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
  const candidatos = [
    join(homedir(), ".config", "higgsfield", "credentials.json"),
    join(appData, "higgsfield", "credentials.json"),
    join(homedir(), ".higgsfield", "credentials.json"),
    join(homedir(), "Library", "Application Support", "higgsfield", "credentials.json"),
  ];
  return candidatos.find((c) => existsSync(c)) ?? null;
}

const caminho = process.env.HF_CREDENTIALS ?? acharCredenciais();
if (!caminho) {
  console.log("1. credenciais: NAO encontradas.");
  console.log("   Rode `higgsfield auth login` e complete o sign-in no navegador.");
  process.exit(1);
}

const cred = JSON.parse(readFileSync(caminho, "utf8"));
console.log("1. credenciais: encontradas em", caminho);
console.log("   campos:", Object.keys(cred).join(", "));
const refresh = cred.refresh_token ?? null;
console.log("   refresh_token:", refresh ? `${refresh.length} caracteres` : "AUSENTE");

// 2. token: aproveita o do arquivo enquanto valer
let access = cred.access_token ?? null;
const restaSegundos = cred.expires_at ? Number(cred.expires_at) - Math.floor(Date.now() / 1000) : null;
console.log(
  "\n2. access_token do arquivo:",
  restaSegundos === null ? "sem expires_at" : `${restaSegundos}s de validade`,
);

if ((restaSegundos === null || restaSegundos < 120) && refresh) {
  console.log("   vencido ou quase: renovando no Clerk");
  const r = await fetch(CLERK, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: CLIENT_ID }),
  });
  if (!r.ok) {
    console.log("   recusado:", r.status, (await r.text()).slice(0, 200));
    console.log("   Rode `higgsfield auth login` de novo.");
    process.exit(1);
  }
  const d = await r.json();
  access = d.access_token;
  console.log(`   ok, vale ${d.expires_in}s`);
  // devolve o token novo ao arquivo: o antigo acabou de morrer
  if (d.refresh_token && d.refresh_token !== refresh) {
    cred.refresh_token = d.refresh_token;
    cred.access_token = d.access_token;
    if (cred.expires_at !== undefined) cred.expires_at = Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600);
    writeFileSync(caminho, JSON.stringify(cred, null, 2));
    console.log("   credencial local regravada (a CLI continua funcionando)");
  }
} else {
  console.log("   aproveitando: nao renova, para nao queimar o refresh do arquivo");
}

if (!access) {
  console.log("\nSem access_token. Rode `higgsfield auth login`.");
  process.exit(1);
}

// 3. workspace: o gateway exige o id em cabecalho, e e aqui que o saldo aparece
let workspace = null;
async function chamar(rota) {
  const r = await fetch(`${BASE}${rota}`, {
    headers: {
      Authorization: `Bearer ${access}`,
      Accept: "application/json",
      ...(workspace ? { "X-Fnf-Workspace-Id": workspace } : {}),
    },
  });
  return { status: r.status, corpo: await r.text() };
}

const ws = await chamar("/developer/v2alpha/account/workspaces");
console.log("\n3. workspaces:", ws.status);
if (ws.status === 200) {
  const itens = JSON.parse(ws.corpo).items ?? [];
  for (const w of itens) {
    console.log(`   ${w.id}  plano=${w.plan_type}  creditos=${w.credits}  papel=${w.user_role}`);
  }
  workspace = itens[0]?.id ?? null;
} else {
  console.log("  ", ws.corpo.slice(0, 300));
  process.exit(1);
}

// 4. saldo pela rota dedicada, agora com o cabecalho
const saldo = await chamar("/developer/v2alpha/account/balance");
console.log("\n4. saldo:", saldo.status, saldo.corpo.slice(0, 300));

// 5. modelos: os ilimitados do plano aparecem aqui?
const tipos = await chamar("/developer/v2alpha/job_types");
console.log("\n5. job_types:", tipos.status);
if (tipos.status === 200) {
  const d = JSON.parse(tipos.corpo);
  const lista = Array.isArray(d) ? d : (d.items ?? d.job_types ?? d.data ?? []);
  const nomes = lista.map((x) => (typeof x === "string" ? x : x.name ?? x.id ?? x.slug)).filter(Boolean);
  console.log("   total:", nomes.length);
  const ilimitados = nomes.filter((n) => String(n).includes("unlimited"));
  console.log("   ilimitados:", ilimitados.length ? ilimitados.join(", ") : "nenhum");
  const banana = nomes.filter((n) => /banana|nano/i.test(String(n)));
  console.log("   nano banana:", banana.length ? banana.join(", ") : "nenhum");
  if (!nomes.length) console.log("   corpo cru:", tipos.corpo.slice(0, 300));
} else {
  console.log("  ", tipos.corpo.slice(0, 300));
}
