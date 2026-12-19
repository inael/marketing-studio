// Diagnostico: o que falta para o estudio publicar sozinho hoje.
//
// Le o banco de producao e responde, por marca: tem credencial do Instagram?
// tem horario? quantos rascunhos esperam mídia? E, no geral: a automacao esta
// ligada? Nenhum token e impresso, so presenca e validade.
//
// Rode: node scripts/diag-pendencias.mjs <DATABASE_URL>

import postgres from "postgres";

const url = process.argv[2] ?? process.env.DATABASE_URL;
if (!url) { console.error("uso: node scripts/diag-pendencias.mjs <DATABASE_URL>"); process.exit(1); }
const sql = postgres(url, { ssl: "prefer", max: 1 });

const marcas = await sql`
  select b.slug, b.ativo,
         (b.ig_user_id is not null and b.ig_token is not null) as ig_banco,
         b.ig_token_expira_em,
         b.ig_validado_em, b.ig_invalido,
         b.linkedin_org_id is not null as li,
         (select count(*) from brand_timeslots t where t.brand_id = b.id) as horarios,
         (select count(*) from posts p where p.brand_id = b.id and p.status = 'draft' and p.deleted_at is null) as rascunhos,
         (select count(*) from posts p where p.brand_id = b.id and p.status = 'draft' and p.deleted_at is null
            and (p.media is null or cardinality(p.media) = 0)) as sem_midia
  from brands b where b.ativo order by b.slug`;

// "conferido" e a leitura de ig_validado_em / ig_invalido (migration 0029).
// Quem escreve as duas e a publicacao: cada post que sai carimba a data, e a
// recusa da Meta marca RECUSADO. Marca que nunca publicou mostra "nunca", e
// isso nao a bloqueia de proposito: ausencia de conferencia e ausencia de
// informacao, nao culpa.
function conferencia(m) {
  if (m.ig_invalido) return "RECUSADO";
  if (!m.ig_validado_em) return "nunca";
  const dias = Math.floor((Date.now() - new Date(m.ig_validado_em).getTime()) / 86_400_000);
  return dias === 0 ? "hoje" : `ha ${dias}d`;
}

console.log("marca            | IG | conferido | horarios | rascunhos | sem midia | trava");
for (const m of marcas) {
  const falta = [];
  if (!m.ig_banco) falta.push("sem credencial IG");
  if (m.ig_invalido) falta.push("TOKEN RECUSADO: reconecte a conta");
  if (m.ig_token_expira_em && new Date(m.ig_token_expira_em) < new Date()) falta.push("token vencido");
  if (Number(m.horarios) === 0) falta.push("SEM HORARIO");
  console.log(
    `${m.slug.padEnd(16)} | ${m.ig_banco ? "ok" : "--"} | ${conferencia(m).padStart(9)} | ${String(m.horarios).padStart(8)} | ` +
    `${String(m.rascunhos).padStart(9)} | ${String(m.sem_midia).padStart(9)} | ${falta.join(", ") || "pronta"}`,
  );
}

// `gestor_modo` entra aqui porque e a chave que manda desde 19/12: ela vence
// o `automacao_gestor` antigo, e ler so o antigo diria que a publicacao esta
// no automatico mesmo depois de alguem ter desligado o gestor pelo geral.
const s = await sql`select key, value from app_settings where key in
  ('automacao_ativa','automacao_gestor','gestor_modo','gestor_modo_publicar',
   'ciclo_posts_por_ciclo','posts_por_ciclo','higgsfield_oauth')
  order by key`;
console.log("\nsettings:");
for (const r of s) console.log(`  ${r.key} = ${r.key === "higgsfield_oauth" ? "(credencial presente)" : r.value}`);

// o posto que vale para publicar, resolvido na mesma ordem do app:
// chave da decisao, depois o geral, e so entao a chave antiga
const cfg = Object.fromEntries(s.map((r) => [r.key, r.value]));
const postos = ["off", "consultor", "auto"];
const publicar = postos.includes(cfg.gestor_modo_publicar)
  ? `${cfg.gestor_modo_publicar} (chave da decisao)`
  : postos.includes(cfg.gestor_modo)
    ? `${cfg.gestor_modo} (posto geral)`
    : cfg.automacao_gestor === "on"
      ? "auto (heranca do automacao_gestor)"
      : "off";
console.log(`  -> publicar vale: ${publicar}`);

const est = await sql`select status, count(*) from posts group by status order by 2 desc`;
console.log("\nposts por status:", est.map((r) => `${r.status}=${r.count}`).join("  "));
await sql.end();
