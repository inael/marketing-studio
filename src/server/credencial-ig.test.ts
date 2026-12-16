import { describe, it, expect } from "vitest";
import { credencialDa, ehTokenRecusado } from "./credencial-ig";

describe("credencialDa", () => {
  const env = { META_ITBOOSTER_IG_USER_ID: "IG_ENV", META_ITBOOSTER_ACCESS_TOKEN: "T_ENV" };

  it("o banco ganha do ambiente quando tem as duas pontas", () => {
    const r = credencialDa({ id: "b1", slug: "itbooster", ig_user_id: "IG_DB", ig_token: "T_DB" }, env);
    expect(r).toEqual({ igUserId: "IG_DB", token: "T_DB", origem: "banco" });
  });

  it("cai para o ambiente, e diz que caiu", () => {
    // O `origem` é o ponto: sem ele o fallback era silencioso, e a marca cuja
    // credencial sumiu do banco parecia igual à que usa o ambiente de propósito.
    const r = credencialDa({ id: "b1", slug: "itbooster", ig_user_id: null, ig_token: null }, env);
    expect(r).toEqual({ igUserId: "IG_ENV", token: "T_ENV", origem: "ambiente" });
  });

  it("credencial pela metade não serve", () => {
    // Meio token publica tão bem quanto nenhum, e o erro que a Meta devolve
    // para um id sem token manda procurar no lugar errado.
    expect(credencialDa({ id: "b1", slug: "itbooster", ig_user_id: "IG_DB", ig_token: null }, {})).toBe(null);
    expect(credencialDa({ id: "b1", slug: "outra", ig_user_id: null, ig_token: null }, env)).toBe(null);
  });
});

// As mensagens abaixo são o texto que `graph.ts` monta ao redor da resposta da
// Meta: `Graph API <status>: <corpo>`. Testar o texto inteiro, e não só a
// palavra-chave, é o ponto: é essa string que chega aqui em produção.
describe("ehTokenRecusado", () => {
  it("reconhece token expirado", () => {
    expect(
      ehTokenRecusado(
        'Graph API 400: {"error":{"message":"Error validating access token: Session has expired","type":"OAuthException","code":190}}'
      )
    ).toBe(true);
  });

  it("reconhece token revogado por troca de senha", () => {
    expect(
      ehTokenRecusado(
        'Graph API 400: {"error":{"message":"The user has changed the password","type":"OAuthException","code":190,"error_subcode":460}}'
      )
    ).toBe(true);
  });

  it("não culpa a credencial por falha do post", () => {
    // Estes quatro já aconteceram e NENHUM é problema de token. Se qualquer um
    // marcasse a marca como inválida, uma imagem fora do ar pararia a
    // produção inteira dela até alguém reconectar a conta à toa.
    expect(ehTokenRecusado("Graph API 400: {\"error\":{\"message\":\"The image is not accessible\",\"code\":9004}}")).toBe(false);
    expect(ehTokenRecusado("container ERROR: {\"status_code\":\"ERROR\"}")).toBe(false);
    expect(ehTokenRecusado("container 123 nao ficou pronto")).toBe(false);
    expect(ehTokenRecusado("nenhuma imagem")).toBe(false);
  });

  it("não depende da caixa do texto", () => {
    expect(ehTokenRecusado("GRAPH API 400: OAuthException")).toBe(true);
  });

  it("limite de erro de rede: sem sinal de autenticação, não é recusa", () => {
    // Timeout e DNS não dizem nada sobre o token. Tratá-los como recusa
    // transformaria uma instabilidade de minutos numa marca parada por dias.
    expect(ehTokenRecusado("fetch failed")).toBe(false);
    expect(ehTokenRecusado("ETIMEDOUT")).toBe(false);
  });
});
