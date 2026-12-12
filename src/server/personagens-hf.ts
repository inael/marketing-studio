import { sql } from "./db";
import { uploadPublic } from "./r2";

/**
 * Os personagens treinados da casa, trazidos da Higgsfield para o app.
 *
 * Por que isto existe: a descrição em texto não entrega a mesma pessoa duas
 * vezes. O modelo lê "mulher de 30 anos, cabelo curto" e desenha outro rosto a
 * cada chamada — num story de seis cenas a protagonista troca de cara no meio,
 * que é o jeito mais rápido de um vídeo parecer feito por máquina. O Soul
 * resolve isso: é um modelo treinado nas fotos de um rosto, e devolve sempre
 * aquele rosto. O que faltava era o app saber o id de cada um.
 *
 * O retrato é copiado para o R2 e não apontado na origem. A URL que a
 * Higgsfield devolve pode morrer, e foi exatamente assim que as fotos das
 * marcas se perderam antes: salvas como link de terceiro que expirou semanas
 * depois. Enquanto a cópia não acontece, `foto_externa` fica de pé e a tela
 * sabe que aquele rosto é emprestado.
 */

export type PersonagemTreinado = {
  soul_id: string;
  nome: string;
  tipo: string;
  foto: string | null;
};

/**
 * Cadastra (ou atualiza) um personagem treinado.
 *
 * Idempotente pelo soul_id: a importação roda de novo a cada rosto novo
 * treinado, e sem isso a segunda rodada duplicaria os que já estavam lá. O que
 * a pessoa escreveu à mão em `aparencia` e `bio` NÃO é sobrescrito — o
 * importador traz a identidade, a direção de cena é dela.
 */
export async function salvarPersonagem(
  p: PersonagemTreinado,
  brandId: string | null = null
): Promise<void> {
  const aparencia =
    `Personagem da casa. O rosto vem do modelo treinado "${p.nome}" na Higgsfield ` +
    `(${p.tipo}), não desta descrição: complete aqui roupa, idade aparente e estilo ` +
    `se quiser dirigir a cena.`;
  await sql`
    insert into influencers (brand_id, nome, aparencia, soul_id, soul_tipo, foto_url, foto_externa, ativo)
    values (${brandId}, ${p.nome}, ${aparencia}, ${p.soul_id}, ${p.tipo}, ${p.foto}, ${Boolean(p.foto)}, true)
    on conflict (soul_id) where soul_id is not null
    do update set soul_tipo = excluded.soul_tipo, updated_at = now()`;
}

/**
 * Tira os retratos da origem externa e guarda a cópia no R2.
 *
 * Roda sobre quem ainda tem `foto_externa`. Nunca derruba quem chamou: um
 * retrato que não copiou continua apontando para a origem, que é pior que a
 * cópia mas melhor que nenhum rosto.
 *
 * A Higgsfield serve esses arquivos com content-type errado (`application/json`
 * num PNG). O navegador adivinha pelo conteúdo dentro de uma tag de imagem e
 * por isso a tela funciona, mas qualquer outro consumidor engasga — então a
 * cópia é gravada com o tipo lido dos bytes, não com o que o servidor disse.
 */
export async function copiarRetratosParaR2(): Promise<{ copiados: number; falhas: string[] }> {
  const pendentes = await sql<{ id: string; nome: string; foto_url: string }[]>`
    select id, nome, foto_url from influencers
    where foto_externa = true and foto_url is not null`;

  let copiados = 0;
  const falhas: string[] = [];

  for (const p of pendentes) {
    try {
      const r = await fetch(p.foto_url);
      if (!r.ok) {
        falhas.push(`${p.nome}: a origem respondeu ${r.status}`);
        continue;
      }
      const bytes = Buffer.from(await r.arrayBuffer());
      // o tipo vem dos bytes: o servidor de origem mente sobre isto
      const assinatura = bytes.subarray(0, 4).toString("hex");
      const tipo = assinatura.startsWith("89504e47")
        ? "image/png"
        : assinatura.startsWith("ffd8ff")
          ? "image/jpeg"
          : null;
      if (!tipo) {
        falhas.push(`${p.nome}: o arquivo baixado não é PNG nem JPEG`);
        continue;
      }
      const ext = tipo === "image/png" ? "png" : "jpg";
      const url = await uploadPublic(bytes, `personagens/${p.id}.${ext}`, tipo);
      await sql`update influencers set foto_url = ${url}, foto_externa = false, updated_at = now()
        where id = ${p.id}`;
      copiados++;
    } catch (e) {
      falhas.push(`${p.nome}: ${e instanceof Error ? e.message : "falha ao copiar"}`);
    }
  }

  return { copiados, falhas };
}

/** quantos retratos ainda dependem da origem externa */
export async function retratosEmprestados(): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from influencers where foto_externa = true`;
  return r?.n ?? 0;
}
