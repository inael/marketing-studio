import { describe, it, expect } from "vitest";
import { avaliarMarca, resumoDaFalta, type DadosPublicacao } from "./publicavel";

const AGORA = new Date("2026-12-08T12:00:00Z");

const NADA: DadosPublicacao = {
  slug: "teste",
  igNoBanco: false,
  igNoAmbiente: false,
  linkedinNoBanco: false,
  igValidadoEm: null,
  igInvalido: false,
  horarios: 0,
};

const COMPLETA: DadosPublicacao = { ...NADA, igNoBanco: true, horarios: 3 };

describe("avaliarMarca", () => {
  it("marca sem nada reprova por conta e por horário", () => {
    const r = avaliarMarca(NADA, AGORA);
    expect(r.ok).toBe(false);
    expect(r.faltando.map((f) => f.chave).sort()).toEqual(["conta", "horario"]);
    expect(r.canais).toEqual([]);
  });

  it("marca com conta e horário passa", () => {
    const r = avaliarMarca(COMPLETA, AGORA);
    expect(r.ok).toBe(true);
    expect(r.canais).toEqual(["instagram"]);
    expect(resumoDaFalta(r)).toBe("pronta para publicar");
  });

  it("conta sem horário reprova: o post nasceria sem hora de sair", () => {
    const r = avaliarMarca({ ...COMPLETA, horarios: 0 }, AGORA);
    expect(r.ok).toBe(false);
    expect(r.faltando.map((f) => f.chave)).toEqual(["horario"]);
  });

  it("horário sem conta reprova", () => {
    const r = avaliarMarca({ ...NADA, horarios: 5 }, AGORA);
    expect(r.ok).toBe(false);
    expect(r.faltando.map((f) => f.chave)).toEqual(["conta"]);
  });

  // Esta é a marca itbooster: publica hoje por variável de ambiente, e a
  // trava não pode derrubá-la.
  it("credencial em variável de ambiente conta como conta conectada", () => {
    const r = avaliarMarca({ ...NADA, igNoAmbiente: true, horarios: 1 }, AGORA);
    expect(r.ok).toBe(true);
    expect(r.canais).toEqual(["instagram"]);
  });

  it("LinkedIn sozinho também é canal", () => {
    const r = avaliarMarca({ ...NADA, linkedinNoBanco: true, horarios: 1 }, AGORA);
    expect(r.ok).toBe(true);
    expect(r.canais).toEqual(["linkedin"]);
  });

  it("token recusado na conferência reprova e explica", () => {
    const r = avaliarMarca({ ...COMPLETA, igInvalido: true }, AGORA);
    expect(r.ok).toBe(false);
    expect(r.faltando[0].chave).toBe("token_invalido");
    expect(r.canais).toEqual([]);
  });

  // A ausência de conferência é ausência de informação, não culpa. Se isto
  // reprovasse, a trava bloquearia todas as marcas no primeiro dia, antes de
  // a varredura diária existir.
  it("credencial nunca conferida passa", () => {
    const r = avaliarMarca({ ...COMPLETA, igValidadoEm: null }, AGORA);
    expect(r.ok).toBe(true);
  });

  it("conferência recente passa", () => {
    const r = avaliarMarca({ ...COMPLETA, igValidadoEm: "2026-12-01T12:00:00Z" }, AGORA);
    expect(r.ok).toBe(true);
  });

  it("conferência de mais de 30 dias reprova e diz há quantos dias", () => {
    const r = avaliarMarca({ ...COMPLETA, igValidadoEm: "2026-10-01T12:00:00Z" }, AGORA);
    expect(r.ok).toBe(false);
    expect(r.faltando[0].chave).toBe("token_expirado");
    expect(r.faltando[0].texto).toContain("68 dias");
  });

  it("data inválida não derruba a avaliação", () => {
    const r = avaliarMarca({ ...COMPLETA, igValidadoEm: "nem data é" }, AGORA);
    expect(r.ok).toBe(true);
  });

  it("o resumo junta tudo que falta numa linha", () => {
    const r = avaliarMarca(NADA, AGORA);
    expect(resumoDaFalta(r)).toContain("nenhuma rede conectada");
    expect(resumoDaFalta(r)).toContain("nenhum horário");
  });
});
