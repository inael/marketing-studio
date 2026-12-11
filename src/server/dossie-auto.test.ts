import { describe, it, expect } from "vitest";
import { precisaEstudar, VALIDADE_PADRAO_HORAS } from "./dossie-auto";

const AGORA = new Date("2026-12-11T12:00:00Z");
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 36e5);

describe("quando ler o site sozinho", () => {
  it("marca sem site não tem o que ler", () => {
    const d = precisaEstudar({ site_url: null, temDossie: false }, AGORA);
    expect(d.estudar).toBe(false);
    expect(d.motivo).toContain("sem site");
  });

  it("site só com espaços conta como sem site", () => {
    expect(precisaEstudar({ site_url: "   ", temDossie: false }, AGORA).estudar).toBe(false);
  });

  it("marca recém-cadastrada com site é lida na hora", () => {
    const d = precisaEstudar({ site_url: "https://usetokia.com", temDossie: false }, AGORA);
    expect(d.estudar).toBe(true);
    expect(d.motivo).toContain("ainda não tem dossiê");
  });

  it("dossiê em dia não é relido, e o gasto não se repete", () => {
    const d = precisaEstudar(
      {
        site_url: "https://usetokia.com",
        temDossie: true,
        dossie_em: horasAtras(2),
        dossie_fonte: "https://usetokia.com",
      },
      AGORA,
    );
    expect(d.estudar).toBe(false);
    expect(d.motivo).toContain("em dia");
  });

  it("site trocado relê, porque o dossiê atual é de outra empresa", () => {
    const d = precisaEstudar(
      {
        site_url: "https://jetsend.com.br",
        temDossie: true,
        dossie_em: horasAtras(1),
        dossie_fonte: "https://simplesmail.com.br",
      },
      AGORA,
    );
    expect(d.estudar).toBe(true);
    expect(d.motivo).toContain("mudou");
  });

  it("barra no fim e maiúscula não contam como site diferente", () => {
    const d = precisaEstudar(
      {
        site_url: "https://UseTokia.com/",
        temDossie: true,
        dossie_em: horasAtras(1),
        dossie_fonte: "https://usetokia.com",
      },
      AGORA,
    );
    expect(d.estudar).toBe(false);
  });

  it("dossiê velho é relido", () => {
    const d = precisaEstudar(
      {
        site_url: "https://usetokia.com",
        temDossie: true,
        dossie_em: horasAtras(VALIDADE_PADRAO_HORAS + 1),
        dossie_fonte: "https://usetokia.com",
      },
      AGORA,
    );
    expect(d.estudar).toBe(true);
    expect(d.motivo).toContain("dias");
  });

  it("dossiê sem data é relido, em vez de ser considerado eterno", () => {
    const d = precisaEstudar(
      { site_url: "https://usetokia.com", temDossie: true, dossie_em: null, dossie_fonte: "https://usetokia.com" },
      AGORA,
    );
    expect(d.estudar).toBe(true);
  });

  it("data corrompida não trava a decisão", () => {
    const d = precisaEstudar(
      { site_url: "https://usetokia.com", temDossie: true, dossie_em: "ontem", dossie_fonte: "https://usetokia.com" },
      AGORA,
    );
    expect(d.estudar).toBe(true);
  });

  it("dossiê sem fonte registrada vale pela data, e não relê à toa", () => {
    const d = precisaEstudar(
      { site_url: "https://usetokia.com", temDossie: true, dossie_em: horasAtras(3), dossie_fonte: null },
      AGORA,
    );
    expect(d.estudar).toBe(false);
  });
});
