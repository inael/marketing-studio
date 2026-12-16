import { describe, it, expect } from "vitest";
import { ehTokenRecusado } from "./credencial-ig";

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
