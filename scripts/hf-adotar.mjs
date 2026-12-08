// Leva a credencial da assinatura Higgsfield do login local para o banco.
//
// O login (`higgsfield auth login`) acontece numa maquina com navegador e
// grava um credentials.json. Dentro dele esta o refresh_token, que e a parte
// durável: com ele o servidor renova o access_token sozinho, sem navegador.
// Este script faz essa travessia, uma vez.
//
// CONFERE ANTES DE GRAVAR: troca o refresh por um access e consulta o saldo.
// Gravar um refresh morto faria a assinatura parecer conectada e so falhar na
// hora de gerar a arte, que e o pior momento para descobrir.
//
// Nunca imprime o token, so o tamanho, para provar que foi lido.
//
// Uso:
//   node scripts/hf-adotar.mjs <DATABASE_URL>
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import postgres from "postgres";

const BASE = "https://fnf-api-gw.higgsfield.ai/fnf";
const CLERK = "https://clerk.higgsfield.ai/oauth/token";
const CLIENT_ID = "sRGCQJvvJkPrrtRj";
const CHAVE = "higgsfield_oauth";

const dbUrl = process.argv[2] ?? process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("uso: node scripts/hf-adotar.mjs <DATABASE_URL>");
  process.exit(1);
}

function acharCredenciais() {
  const appData = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
  const candidatos = [
    path.join(appData, "higgsfield", "credentials.json"),
    path.join(appData, "higgsfield", "cli", "credentials.json"),
    path.join(os.homedir(), ".higgsfield", "credentials.json"),
    path.join(os.homedir(), ".config", "higgsfield", "credentials.json"),
    path.join(os.homedir(), "Library", "Application Support", "higgsfield", "credentials.json"),
  ];
  return candidatos.find((c) => fs.existsSync(c)) ?? null;
}

const caminho = process.env.HF_CREDENTIALS ?? acharCredenciais();
if (!caminho) {
  console.error("Nao achei credentials.json. Rode `higgsfield auth login` primeiro.");
  process.exit(1);
}

const cred = JSON.parse(fs.readFileSync(caminho, "utf8"));
const refresh = cred.refresh_token ?? cred.refreshToken;
if (!refresh) {
  console.error(`O arquivo ${caminho} nao tem refresh_token. Campos: ${Object.keys(cred).join(", ")}`);
  process.exit(1);
}
console.log(`credencial lida de ${caminho} (refresh_token de ${refresh.length} caracteres)`);

// 1. confere: troca o refresh por um access
const r = await fetch(CLERK, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: cred.client_id ?? CLIENT_ID,
  }),
});
if (!r.ok) {
  console.error(`O Clerk recusou a renovacao (${r.status}): ${(await r.text()).slice(0, 300)}`);
  console.error("Nada foi gravado.");
  process.exit(1);
}
const tok = await r.json();
if (!tok.access_token) {
  console.error("Renovacao sem access_token. Nada foi gravado.");
  process.exit(1);
}
const rotacionou = Boolean(tok.refresh_token && tok.refresh_token !== refresh);
console.log(`renovacao ok, access_token vale ${tok.expires_in}s, rotacionou o refresh: ${rotacionou ? "sim" : "nao"}`);

// 2. confere: o workspace responde. E esta rota, nao /account/balance, porque
// e ela que traz credito e plano juntos e identifica a carteira que o gateway
// exige em cabecalho (X-Fnf-Workspace-Id) nas outras chamadas.
const s = await fetch(`${BASE}/developer/v2alpha/account/workspaces`, {
  headers: { Authorization: `Bearer ${tok.access_token}`, Accept: "application/json" },
});
if (!s.ok) {
  console.error(`O gateway recusou o token (${s.status}): ${(await s.text()).slice(0, 300)}`);
  console.error("Nada foi gravado.");
  process.exit(1);
}
const ws = (await s.json()).items?.[0];
if (!ws?.id) {
  console.error("A conta nao tem workspace. Nada foi gravado.");
  process.exit(1);
}
console.log(`assinatura: plano ${ws.plan_type}, ${ws.credits} creditos, workspace ${ws.id}`);

// 3. grava o refresh MAIS NOVO: o antigo acabou de ser invalidado pela conferencia
const sql = postgres(dbUrl, { max: 1, ssl: false });
const valor = JSON.stringify({
  refresh_token: tok.refresh_token ?? refresh,
  access_token: tok.access_token,
  expira_em: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000).toISOString(),
  client_id: cred.client_id ?? undefined,
  workspace_id: ws.id,
});
await sql`
  insert into app_settings (key, value) values (${CHAVE}, ${valor})
  on conflict (key) do update set value = excluded.value`;
await sql.end();
console.log(`gravado em app_settings.${CHAVE}. A assinatura esta disponivel para o app.`);

// Devolve o refresh novo ao arquivo da CLI.
//
// Sem isso a CLI local morre: o Clerk invalida o refresh antigo a cada troca,
// e a conferencia acima acabou de trocar. O arquivo ficaria com um token morto
// e o proximo `higgsfield` pediria login de novo, sem motivo aparente.
if (rotacionou) {
  try {
    const atual = JSON.parse(fs.readFileSync(caminho, "utf8"));
    atual.refresh_token = tok.refresh_token;
    atual.access_token = tok.access_token;
    if (atual.expires_at !== undefined) {
      atual.expires_at = Math.floor(Date.now() / 1000) + (tok.expires_in ?? 3600);
    }
    fs.writeFileSync(caminho, JSON.stringify(atual, null, 2));
    console.log("credencial local atualizada: a CLI continua funcionando nesta maquina.");
  } catch (e) {
    console.log(`AVISO: nao consegui atualizar ${caminho} (${e.message}).`);
    console.log("A CLI local pode pedir login de novo. O app NAO e afetado: o token dele esta no banco.");
  }
}
