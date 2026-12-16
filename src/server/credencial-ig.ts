// Quem escreve `ig_validado_em` e `ig_invalido` (migration 0029).
//
// As duas colunas existiam só na leitura: `publicavel.ts` sabe o que fazer com
// elas, mas nada no sistema as preenchia. Coluna que ninguém escreve é regra
// que nunca dispara, e a trava de token recusado valia zero na prática.
//
// A publicação é o lugar certo para carimbar as duas, porque é a única hora em
// que o sistema fala com a Meta usando o token de verdade. Uma varredura
// diária dedicada (bloco 2 da spec) continua valendo a pena para a marca que
// passa semanas sem publicar; esta é a parte que já dá para ter de graça, no
// caminho que já existe.

import { sql } from "./db";
import { conferirConta, type IgAccount } from "./graph";
import { notificar } from "./notificacoes";
import { listAllBrands } from "./brands";

/**
 * A Meta recusou o token, ou foi outra falha qualquer?
 *
 * A distinção importa porque as consequências são opostas. Imagem fora do ar,
 * container que não fica pronto, legenda recusada: problema do post, e a marca
 * segue publicando o próximo. Token recusado: problema da marca, e todo post
 * dela vai falhar igual até alguém reconectar a conta.
 *
 * Marcar inválido por engano é caro: para a produção inteira da marca até
 * alguém notar. Então o teste é por sinal explícito de autenticação, e na
 * dúvida a resposta é não.
 */
export function ehTokenRecusado(mensagem: string): boolean {
  const m = mensagem.toLowerCase();
  return (
    m.includes("oauthexception") ||
    m.includes('"code":190') ||
    m.includes("error validating access token") ||
    m.includes("session has expired") ||
    m.includes("access token has expired") ||
    m.includes("invalid oauth access token")
  );
}

type MarcaComCredencial = { id: string; slug: string; ig_user_id?: string | null; ig_token?: string | null };

/**
 * De onde sai a credencial desta marca: banco primeiro, ambiente depois.
 *
 * A ordem é a mesma de `publicavel-db.ts`, e precisa ser: se divergissem, a
 * trava bloquearia justamente quem publica por variável de ambiente.
 *
 * O `origem` existe por causa do bloco 2.2. O fallback para o ambiente era
 * silencioso, e silêncio aqui esconde dois casos opostos: a itbooster, que
 * publica por ambiente de propósito, e a marca cuja credencial sumiu do banco
 * sem ninguém notar, porque o ambiente cobriu a falta. Quem chama decide o que
 * fazer com a informação; este módulo só não a joga fora.
 */
export function credencialDa(
  brand: MarcaComCredencial,
  env: Record<string, string | undefined>
): (IgAccount & { origem: "banco" | "ambiente" }) | null {
  if (brand.ig_user_id && brand.ig_token) {
    return { igUserId: brand.ig_user_id, token: brand.ig_token, origem: "banco" };
  }
  const p = brand.slug.toUpperCase();
  const id = env[`META_${p}_IG_USER_ID`];
  const tok = env[`META_${p}_ACCESS_TOKEN`];
  if (id && tok) return { igUserId: id, token: tok, origem: "ambiente" };
  return null;
}

/**
 * A varredura diária (bloco 2.4), que roda na manutenção.
 *
 * Existe porque o carimbo da publicação só alcança quem publica. A marca que
 * passa três semanas sem post tem o token vencendo em silêncio, e descobrir
 * isso na hora de publicar é descobrir no pior momento possível.
 *
 * Falha de rede não é informação sobre o token: a credencial fica como estava,
 * e a próxima rodada tenta de novo. Só a recusa explícita da Meta marca a
 * marca, e só nesse caso o time é avisado, porque notificação que chega por
 * instabilidade de rede ensina a ignorar notificação.
 */
export async function conferirCredenciais(env: Record<string, string | undefined> = process.env) {
  let conferidas = 0;
  let recusadas = 0;
  let semCredencial = 0;
  let indisponiveis = 0;

  for (const b of await listAllBrands()) {
    const acc = credencialDa(b as MarcaComCredencial, env);
    if (!acc) {
      semCredencial++;
      continue;
    }
    try {
      await conferirConta(acc);
      await marcarIgConferido(b.id);
      conferidas++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!ehTokenRecusado(msg)) {
        // rede instável, Meta fora do ar, limite de chamadas: não se conclui
        // nada sobre a credencial, então nada é escrito.
        indisponiveis++;
        continue;
      }
      const jaEstavaRecusada = Boolean((b as unknown as { ig_invalido?: boolean }).ig_invalido);
      await marcarIgRecusado(b.id);
      recusadas++;
      // avisa uma vez, na virada. Repetir todo dia a mesma recusa é o jeito
      // mais rápido de ensinar o time a não ler as notificações.
      if (!jaEstavaRecusada) {
        await notificar({
          tipo: "acao",
          titulo: `Instagram de ${b.nome} recusou a credencial`,
          detalhe:
            "a conferência diária foi recusada pela Meta. A marca fica fora da produção automática até reconectar a conta.",
          href: `/marcas/${b.slug}/conectar`,
        });
      }
    }
  }
  return { conferidas, recusadas, semCredencial, indisponiveis };
}

/** a credencial funcionou agora: carimba a conferência e limpa a recusa */
export async function marcarIgConferido(brandId: string): Promise<void> {
  await sql`
    update brands set ig_validado_em = now(), ig_invalido = false
    where id = ${brandId}`;
}

/**
 * a Meta recusou a credencial: a marca para de receber trabalho automático
 * até alguém reconectar a conta (`avaliarMarca` tira o Instagram dos canais)
 */
export async function marcarIgRecusado(brandId: string): Promise<void> {
  await sql`
    update brands set ig_validado_em = now(), ig_invalido = true
    where id = ${brandId}`;
}
