// Aplica as migrations do db/migrations em ordem, uma vez cada.
//
// POR QUE ISTO FOI REESCRITO (09/12/2026): a versao anterior tinha a lista de
// arquivos escrita a mao e continha so a 0001 e o seed. As migrations 0002 a
// 0021 NUNCA passaram por aqui; foram aplicadas a mao, uma por uma, e algumas
// ficaram pelo caminho. Um migrate que esquece arquivo novo nao protege
// ninguem: ele mente dizendo "ok".
//
// CORRECAO (16/12/2026): este comentario dizia que `ig_validado_em` e
// `ig_invalido` eram da migration 0009 e tinham ficado pelo caminho. Nao
// eram. A 0009 so cria `ig_token_expira_em`; as duas colunas nunca foram
// escritas em migration nenhuma, e por isso o `catch` de `publicavel-db.ts`
// rodava em toda chamada. Agora elas existem, na 0029. O erro de diagnostico
// ficou registrado porque custou uma semana: procurou-se por um arquivo
// perdido quando o arquivo nunca tinha sido escrito.
//
// Agora: le o diretorio, ordena por nome, e aplica o que ainda nao foi aplicado,
// registrando em `schema_migrations`. Cada arquivo roda numa transacao; se
// falhar, nada daquele arquivo fica pela metade e o processo para ali, em vez de
// seguir e deixar o banco num estado que ninguem sabe descrever.
//
//   node scripts/migrate.mjs            aplica o que falta
//   node scripts/migrate.mjs --dry      so lista o que falta
//   node scripts/migrate.mjs --marcar   registra as pendentes como aplicadas
//                                       SEM rodar (baseline de banco antigo)
//
// O seed roda por ultimo e so com --seed, porque e dado de exemplo, nao esquema.

import postgres from "postgres";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("falta DATABASE_URL");
  process.exit(1);
}

const dry = process.argv.includes("--dry");
const marcar = process.argv.includes("--marcar");
const comSeed = process.argv.includes("--seed");
const sql = postgres(url, { max: 1 });

await sql`create table if not exists schema_migrations (
  arquivo text primary key,
  aplicada_em timestamptz not null default now()
)`;

const dir = "db/migrations";
const arquivos = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const jaFeitas = new Set((await sql`select arquivo from schema_migrations`).map((r) => r.arquivo));
const pendentes = arquivos.filter((f) => !jaFeitas.has(f));

if (!pendentes.length) console.log("nada pendente:", arquivos.length, "migrations ja aplicadas");

for (const f of pendentes) {
  if (dry) {
    console.log("pendente:", f);
    continue;
  }
  if (marcar) {
    await sql`insert into schema_migrations (arquivo) values (${f}) on conflict do nothing`;
    console.log("marcada sem rodar:", f);
    continue;
  }
  const texto = readFileSync(path.join(dir, f), "utf8");
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(texto);
      await tx`insert into schema_migrations (arquivo) values (${f})`;
    });
    console.log("aplicada:", f);
  } catch (e) {
    console.error("\nFALHOU em", f, "\n ", e.message);
    console.error("\nNada deste arquivo foi gravado. Resolva e rode de novo.");
    console.error("Se o objeto ja existe no banco por ter sido criado a mao,");
    console.error("use --marcar para registrar as pendentes sem executar.\n");
    await sql.end();
    process.exit(1);
  }
}

if (comSeed) {
  console.log("applying db/seed_itbooster.sql");
  await sql.unsafe(readFileSync("db/seed_itbooster.sql", "utf8"));
}

await sql.end();
console.log("ok");
