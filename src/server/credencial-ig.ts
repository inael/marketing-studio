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
