// Leitura do banco para a regra de `publicavel.ts`.
//
// Mora separado de propósito, mesma razão de `etapas.ts` e `ciclos-db.ts`:
// `publicavel.ts` abre conexão nenhuma, então o teste da regra roda sem subir
// banco. Juntar os dois arrastaria o app inteiro para dentro do teste.

import { sql } from "./db";
import type { Brand } from "./brands";
import { avaliarMarca, type DadosPublicacao, type Publicavel } from "./publicavel";

type LinhaMarca = Pick<Brand, "id" | "slug" | "ig_user_id" | "ig_token" | "linkedin_org_id"> & {
  ig_validado_em?: string | null;
  ig_invalido?: boolean | null;
  horarios: number;
};

function dadosDa(l: LinhaMarca, env: Record<string, string | undefined>): DadosPublicacao {
  // Mesma regra do resolveAccount em publish.ts: banco primeiro, ambiente
  // depois. Se divergissem, a trava bloquearia justamente a itbooster, que é
  // a única marca publicando hoje, e por variável de ambiente.
  const p = l.slug.toUpperCase();
  return {
    slug: l.slug,
    igNoBanco: Boolean(l.ig_user_id && l.ig_token),
    igNoAmbiente: Boolean(env[`META_${p}_IG_USER_ID`] && env[`META_${p}_ACCESS_TOKEN`]),
    linkedinNoBanco: Boolean(l.linkedin_org_id),
    igValidadoEm: l.ig_validado_em ?? null,
    igInvalido: Boolean(l.ig_invalido),
    horarios: Number(l.horarios ?? 0),
  };
}

async function linhas(apenas?: string): Promise<LinhaMarca[]> {
  // A contagem de horários vem por subconsulta, e não por join com group by,
  // para que a marca SEM horário apareça com zero em vez de sumir da lista.
  // Marca que some da lista não fica bloqueada: fica esquecida.
  //
  // Aqui havia um `catch` que, se a consulta falhasse, repetia a leitura com
  // `null` e `false` no lugar de `ig_validado_em` e `ig_invalido`. Existia
  // para o intervalo entre o deploy do código e o da migration que cria as
  // duas colunas. A migration nunca foi escrita (só veio na 0029), então o
  // caminho degradado era o único que rodava, e engolia junto qualquer outro
  // erro de banco respondendo que nenhuma credencial fora recusada. Agora as
  // colunas existem: se a consulta falhar, é problema de verdade e precisa
  // aparecer, não ser convertido em otimismo.
  return sql<LinhaMarca[]>`
    select b.id, b.slug, b.ig_user_id, b.ig_token, b.linkedin_org_id,
           b.ig_validado_em, b.ig_invalido,
           (select count(*) from brand_timeslots t where t.brand_id = b.id) as horarios
    from brands b
    where b.ativo ${apenas ? sql`and b.id = ${apenas}` : sql``}`;
}

export async function marcaPublicavel(brandId: string): Promise<Publicavel> {
  const [l] = await linhas(brandId);
  if (!l) return { ok: false, faltando: [{ chave: "conta", texto: "marca não encontrada" }], canais: [] };
  return avaliarMarca(dadosDa(l, process.env));
}

/** o estado de todas as marcas ativas, numa consulta só (uso dos crons) */
export async function marcasPublicaveis(): Promise<Map<string, Publicavel>> {
  const mapa = new Map<string, Publicavel>();
  for (const l of await linhas()) mapa.set(l.id, avaliarMarca(dadosDa(l, process.env)));
  return mapa;
}
