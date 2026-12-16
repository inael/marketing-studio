// Nenhum token aparece em tela ou em log? (bloco 2.5)
//
// A varredura e estatica de proposito: procura no CODIGO os tres jeitos de um
// segredo escapar neste app, em vez de esperar o segredo vazar em producao
// para so entao descobrir.
//
//   1. LOG. `console.*` que recebe o token, ou o objeto da marca inteiro
//      (`select * from brands` traz `ig_token`, entao logar a marca loga o
//      token). Log da Vercel fica retido por dias e e lido por quem tiver
//      acesso ao projeto.
//
//   2. TELA. Prop de componente client com nome de segredo. Em RSC, tudo que
//      atravessa a fronteira server -> client viaja no payload que o navegador
//      baixa: passar `ig_token` para um componente "use client" publica o
//      token no HTML, mesmo que a tela nunca o desenhe.
//
//   3. RESPOSTA DE API. `NextResponse.json` devolvendo a marca inteira, pela
//      mesma razao do item 1.
//
// Falso positivo e barato de resolver (renomear a variavel, escolher as
// colunas); falso negativo custa um token vazado. Entao a regra e larga e o
// script e chato.
//
//   node scripts/diag-segredos.mjs

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const raiz = path.join(process.cwd(), "src");
const SEGREDO = /(ig_token|access_token|accessToken|client_secret|app_secret|cron_secret|r2_secret|service_role)/i;

function arquivos(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const p = path.join(dir, nome);
    if (statSync(p).isDirectory()) saida.push(...arquivos(p));
    else if (/\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome)) saida.push(p);
  }
  return saida;
}

const achados = [];
function achar(arquivo, linha, n, porque) {
  achados.push({ arquivo: path.relative(process.cwd(), arquivo), n, porque, linha: linha.trim().slice(0, 100) });
}

for (const arquivo of arquivos(raiz)) {
  const texto = readFileSync(arquivo, "utf8");
  const ehClient = /^\s*["']use client["']/m.test(texto);
  const linhas = texto.split("\n");

  for (const [i, linha] of linhas.entries()) {
    const n = i + 1;
    const t = linha.trim();
    if (t.startsWith("//") || t.startsWith("*")) continue;

    // 1. log com segredo, ou log do objeto da marca
    if (/console\.(log|info|warn|error|debug)/.test(t)) {
      if (SEGREDO.test(t)) achar(arquivo, linha, n, "log com nome de segredo");
      else if (/\b(brand|marca)\b\s*[,)]/.test(t)) achar(arquivo, linha, n, "log do objeto da marca (traz ig_token)");
    }

    // 2. prop de componente client com nome de segredo
    if (ehClient && SEGREDO.test(t) && /^\s*(ig_token|access_token|accessToken)\s*[:?]/.test(t)) {
      achar(arquivo, linha, n, "prop de componente client com nome de segredo");
    }

    // 3. resposta de API devolvendo a marca inteira
    if (/NextResponse\.json\(/.test(t)) {
      if (SEGREDO.test(t)) achar(arquivo, linha, n, "resposta de API com nome de segredo");
      else if (/json\(\s*(brand|marca|b)\s*\)/.test(t)) achar(arquivo, linha, n, "resposta de API com a marca inteira");
    }
  }

  // JSX que imprime o segredo direto na tela
  for (const m of texto.matchAll(/\{[^}]*\b(ig_token|access_token|accessToken)\b[^}]*\}/g)) {
    const antes = texto.slice(0, m.index);
    const n = antes.split("\n").length;
    const linha = linhas[n - 1] ?? "";
    // `b.ig_token ? "••••" : ...` so usa a PRESENCA, e e o jeito certo
    if (/\?\s*["'`]/.test(m[0]) || /Boolean\(/.test(m[0])) continue;
    if (/\.tsx$/.test(arquivo)) achar(arquivo, linha, n, "JSX que referencia o segredo");
  }
}

if (!achados.length) {
  console.log("varredura de segredos: nada a corrigir");
  console.log("  (log, prop de client component, resposta de API e JSX conferidos)");
  process.exit(0);
}

console.log(`varredura de segredos: ${achados.length} ponto(s) para olhar\n`);
for (const a of achados) console.log(`  ${a.arquivo}:${a.n}  ${a.porque}\n    ${a.linha}`);
process.exit(1);
