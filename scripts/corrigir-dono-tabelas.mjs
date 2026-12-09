// Devolve ao usuario do app a posse das tabelas criadas a mao pelo superusuario.
//
// O PROBLEMA ENCONTRADO EM 09/12/2026: o app conecta como `ms_app`, dono de 24
// tabelas. Mas `brand_pilares`, `influencer_fotos` e `post_jobs` tinham dono
// `postgres`, porque foram criadas a mao com o superusuario quando o
// `scripts/migrate.mjs` antigo (que so aplicava a 0001) nao dava conta. O
// resultado em producao nao era um erro bonito: era `permission denied for
// table ...` em tres telas -- pilares da marca, fotos do influencer e a fila de
// agentes do workflow -- e o information_schema simplesmente omitia as tabelas,
// o que faz a falha parecer "tabela nao existe" para quem investiga.
//
// Rode com a credencial de SUPERUSUARIO (postgres), uma vez:
//   PG_SUPER_URL=... APP_ROLE=ms_app node scripts/corrigir-dono-tabelas.mjs
//
// Idempotente: ja sendo do app, nao faz nada.

import postgres from "postgres";

const url = process.env.PG_SUPER_URL;
const role = process.env.APP_ROLE ?? "ms_app";
if (!url) {
  console.error("falta PG_SUPER_URL (credencial de superusuario)");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });
const alvos = await sql`
  select tablename from pg_tables
  where schemaname = 'public' and tableowner <> ${role}`;

if (!alvos.length) console.log(`nada a fazer: todas as tabelas ja sao de ${role}`);

for (const { tablename } of alvos) {
  await sql.unsafe(`alter table public."${tablename}" owner to "${role}"`);
  // bigserial cria sequence propria; sem ela o insert falha mesmo com a tabela
  const seqs = await sql`
    select sequence_name from information_schema.sequences
    where sequence_schema = 'public' and sequence_name like ${tablename + "%"}`;
  for (const { sequence_name } of seqs) {
    await sql.unsafe(`alter sequence public."${sequence_name}" owner to "${role}"`);
  }
  console.log(`dono corrigido: ${tablename}${seqs.length ? ` (+${seqs.length} sequence)` : ""}`);
}

await sql.end();
console.log("ok");
