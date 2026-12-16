// O banco tem tudo o que as migrations prometem?
//
// POR QUE ISTO EXISTE: `schema_migrations` responde "este arquivo rodou", e
// isso nao e a mesma pergunta. Em 16/12 descobrimos as duas maneiras de a
// resposta mentir, uma em cada direcao:
//
//   - `ig_validado_em` era lida pelo codigo e nao existia em migration
//     nenhuma. Nenhum registro ia acusar, porque o arquivo nunca foi escrito.
//   - As migrations 0024 a 0028 estavam aplicadas no banco e ausentes do
//     registro, porque foram rodadas a mao. O migrate as listava como
//     pendentes, e rodar o lote teria reexecutado os `update` da 0025.
//
// Entao este script nao olha o registro: le o DDL dos arquivos, extrai o que
// cada um promete criar, e confere contra o `information_schema`. Divergencia
// aqui e divergencia de verdade.
//
// O parser e proposital e deliberadamente bobo: cobre as tres formas que o
// projeto usa (`create table if not exists`, `alter table ... add column`,
// `create [unique] index`). Forma nova que ele nao entenda aparece como
// "ignorado" no fim, em vez de passar por verificada. Silencio aqui seria o
// mesmo erro que o `catch` de publicavel-db.ts cometia.
//
//   node scripts/diag-esquema.mjs

import postgres from "postgres";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("falta DATABASE_URL");
  process.exit(1);
}

const dir = path.join(process.cwd(), "db", "migrations");
const arquivos = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

/** o que os arquivos prometem */
const tabelas = new Map(); // tabela -> arquivo que a cria
const colunas = []; // { tabela, coluna, arquivo }
const indices = []; // { nome, arquivo }
const ignorado = []; // { arquivo, linha }

for (const arquivo of arquivos) {
  const texto = readFileSync(path.join(dir, arquivo), "utf8");
  // tira comentario de linha para nao casar DDL citado em comentario
  const limpo = texto
    .split("\n")
    .map((l) => (l.trimStart().startsWith("--") ? "" : l))
    .join("\n");

  for (const m of limpo.matchAll(/create\s+table\s+if\s+not\s+exists\s+([a-z_0-9.]+)/gi)) {
    tabelas.set(m[1].replace(/^public\./, ""), arquivo);
  }
  for (const m of limpo.matchAll(
    /alter\s+table\s+([a-z_0-9.]+)\s+add\s+column\s+if\s+not\s+exists\s+([a-z_0-9]+)/gi
  )) {
    colunas.push({ tabela: m[1].replace(/^public\./, ""), coluna: m[2], arquivo });
  }
  for (const m of limpo.matchAll(/create\s+(?:unique\s+)?index\s+if\s+not\s+exists\s+([a-z_0-9]+)/gi)) {
    indices.push({ nome: m[1], arquivo });
  }

  // DDL que o parser nao reconhece: precisa aparecer, nao sumir
  for (const [i, linha] of limpo.split("\n").entries()) {
    const t = linha.trim().toLowerCase();
    if (!t) continue;
    const conhecido =
      /^create\s+table\s+if\s+not\s+exists/.test(t) ||
      /^alter\s+table\s+[a-z_0-9.]+\s+add\s+column\s+if\s+not\s+exists/.test(t) ||
      /^create\s+(unique\s+)?index\s+if\s+not\s+exists/.test(t);
    const ddl = /^(create|alter|drop)\s/.test(t);
    if (ddl && !conhecido) ignorado.push({ arquivo, linha: `${i + 1}: ${linha.trim().slice(0, 90)}` });
  }
}

const sql = postgres(url, { max: 1 });

const tabelasNoBanco = new Set(
  (await sql`select tablename from pg_tables where schemaname = 'public'`).map((r) => r.tablename)
);
const colunasNoBanco = new Set(
  (
    await sql`select table_name, column_name from information_schema.columns where table_schema = 'public'`
  ).map((r) => `${r.table_name}.${r.column_name}`)
);
const indicesNoBanco = new Set(
  (await sql`select indexname from pg_indexes where schemaname = 'public'`).map((r) => r.indexname)
);
const registradas = new Set((await sql`select arquivo from schema_migrations`).map((r) => r.arquivo));

const faltando = { tabelas: [], colunas: [], indices: [] };

for (const [t, arquivo] of tabelas) if (!tabelasNoBanco.has(t)) faltando.tabelas.push(`${t} (${arquivo})`);
for (const c of colunas) {
  // coluna de tabela ausente ja esta contada na tabela
  if (!tabelasNoBanco.has(c.tabela)) continue;
  if (!colunasNoBanco.has(`${c.tabela}.${c.coluna}`))
    faltando.colunas.push(`${c.tabela}.${c.coluna} (${c.arquivo})`);
}
for (const i of indices) if (!indicesNoBanco.has(i.nome)) faltando.indices.push(`${i.nome} (${i.arquivo})`);

console.log(`migrations no diretorio: ${arquivos.length}  |  registradas: ${registradas.size}`);
const naoRegistradas = arquivos.filter((f) => !registradas.has(f));
if (naoRegistradas.length) {
  console.log("\nNAO REGISTRADAS (aplicadas a mao, ou pendentes de verdade):");
  for (const f of naoRegistradas) console.log(`  ${f}`);
}

console.log(
  `\nprometido pelos arquivos: ${tabelas.size} tabelas, ${colunas.length} colunas, ${indices.length} indices`
);

let erro = false;
for (const [titulo, lista] of Object.entries(faltando)) {
  if (!lista.length) continue;
  erro = true;
  console.log(`\nFALTA NO BANCO (${titulo}):`);
  for (const x of lista) console.log(`  ${x}`);
}

if (ignorado.length) {
  console.log(`\nDDL que este script NAO verifica (${ignorado.length} linhas):`);
  for (const x of ignorado.slice(0, 20)) console.log(`  ${x.arquivo} ${x.linha}`);
  if (ignorado.length > 20) console.log(`  ... e mais ${ignorado.length - 20}`);
  console.log("  (constraint, trigger, update de dado: conferir a mao se mudou algo)");
}

console.log(erro ? "\nDIVERGENTE" : "\nesquema conferido: o banco tem tudo que os arquivos prometem");
await sql.end();
process.exit(erro ? 1 : 0);
