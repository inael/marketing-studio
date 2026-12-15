import { describe, it, expect } from "vitest";
import {
  orcamentoDeArte,
  cabeOutraImagem,
  CREDITO_POR_IMAGEM,
  TETO_CREDITOS_PADRAO,
  PISO_SALDO_PADRAO,
  TETO_OR_DIA_PADRAO,
  MARCA_OPENROUTER,
  imagensOpenRouterHoje,
} from "./arte-orcamento";

describe("orçamento da arte automática", () => {
  it("desligada não gasta nada, mesmo com saldo cheio", () => {
    const o = orcamentoDeArte({ ligada: false, saldo: 10_000 });
    expect(o.restante).toBe(0);
    expect(o.motivo).toContain("desligada");
  });

  it("sem assinatura conectada não gasta nada", () => {
    expect(orcamentoDeArte({ ligada: true, saldo: null }).restante).toBe(0);
    expect(orcamentoDeArte({ ligada: true, saldo: 500, precisaLogin: true }).restante).toBe(0);
  });

  it("respeita o teto quando o saldo é folgado", () => {
    const o = orcamentoDeArte({ ligada: true, saldo: 500, teto: 20, piso: 100 });
    expect(o.restante).toBe(20);
  });

  it("respeita o piso quando o saldo é curto: é ele que manda, não o teto", () => {
    // 110 de saldo, piso 100: só 10 podem ser gastos, mesmo com teto de 20
    const o = orcamentoDeArte({ ligada: true, saldo: 110, teto: 20, piso: 100 });
    expect(o.restante).toBe(10);
  });

  it("saldo no piso ou abaixo dele não libera nada", () => {
    expect(orcamentoDeArte({ ligada: true, saldo: 100, teto: 20, piso: 100 }).restante).toBe(0);
    expect(orcamentoDeArte({ ligada: true, saldo: 40, teto: 20, piso: 100 }).restante).toBe(0);
    expect(orcamentoDeArte({ ligada: true, saldo: 0, piso: 100 }).motivo).toContain("piso");
  });

  it("campo mal preenchido em Config cai no padrão em vez de virar NaN", () => {
    // o perigo real: NaN em Math.min devolve NaN, e `restante >= 2` com NaN é
    // falso, então o limite "funcionaria" por acidente. Mas um piso NaN some,
    // e aí a automação gastaria o plano inteiro.
    const o = orcamentoDeArte({
      ligada: true,
      saldo: 500,
      teto: "abc" as unknown as number,
      piso: "" as unknown as number,
    });
    expect(o.restante).toBe(TETO_CREDITOS_PADRAO);
    expect(o.piso).toBe(PISO_SALDO_PADRAO);
    expect(Number.isFinite(o.restante)).toBe(true);
  });

  it("teto negativo não vira crédito extra", () => {
    const o = orcamentoDeArte({ ligada: true, saldo: 500, teto: -50, piso: 100 });
    expect(o.restante).toBe(TETO_CREDITOS_PADRAO);
  });

  it("teto zero é uma escolha legítima: pausa sem desligar", () => {
    const o = orcamentoDeArte({ ligada: true, saldo: 500, teto: 0, piso: 100 });
    expect(o.restante).toBe(0);
  });

  it("cabeOutraImagem para quando sobra menos que uma imagem", () => {
    expect(cabeOutraImagem(CREDITO_POR_IMAGEM)).toBe(true);
    expect(cabeOutraImagem(CREDITO_POR_IMAGEM - 1)).toBe(false);
    expect(cabeOutraImagem(0)).toBe(false);
  });

  it("o teto cobre a execução inteira, não cada marca", () => {
    // simula o laço: três marcas consumindo do mesmo orçamento
    const o = orcamentoDeArte({ ligada: true, saldo: 500, teto: 10, piso: 100 });
    let restante = o.restante;
    let imagens = 0;
    for (let marca = 0; marca < 3; marca++) {
      for (let i = 0; i < 4; i++) {
        if (!cabeOutraImagem(restante)) break;
        restante -= CREDITO_POR_IMAGEM;
        imagens++;
      }
    }
    expect(imagens).toBe(5); // 10 créditos / 2 por imagem, e não 5 por marca
    expect(restante).toBe(0);
  });
});

describe("teto diário: o que já saiu hoje não volta a caber", () => {
  const base = { ligada: true, saldo: 500, teto: 20, piso: 100 };

  it("sem gasto registrado, o teto do dia é o teto inteiro", () => {
    expect(orcamentoDeArte(base).restante).toBe(20);
  });

  it("gasto de hoje desconta do teto", () => {
    expect(orcamentoDeArte({ ...base, gastoHoje: 12 }).restante).toBe(8);
  });

  it("teto do dia esgotado bloqueia a segunda execução", () => {
    const o = orcamentoDeArte({ ...base, gastoHoje: 20 });
    expect(o.restante).toBe(0);
    expect(o.motivo).toContain("teto diário");
  });

  it("gasto acima do teto não vira orçamento negativo", () => {
    expect(orcamentoDeArte({ ...base, gastoHoje: 999 }).restante).toBe(0);
  });

  it("gasto inválido conta como zero, e o teto segue valendo", () => {
    expect(orcamentoDeArte({ ...base, gastoHoje: Number.NaN }).restante).toBe(20);
    expect(orcamentoDeArte({ ...base, gastoHoje: -5 }).restante).toBe(20);
  });

  it("o piso continua mandando quando é mais apertado que o teto do dia", () => {
    // saldo 105, piso 100: só 5 créditos disponíveis, mesmo com teto de 20
    expect(orcamentoDeArte({ ...base, saldo: 105, gastoHoje: 0 }).restante).toBe(5);
  });
});

describe("teto diario do desvio pelo OpenRouter", () => {
  // O desvio tem teto proprio porque a unidade e outra: credito de assinatura
  // ja paga nao se compara com dolar cobrado por imagem.
  const falso = (linhas: unknown) => {
    const calls: string[] = [];
    const sql = (strings: TemplateStringsArray, ...args: unknown[]) => {
      calls.push(strings.join("?") + JSON.stringify(args));
      return Promise.resolve(linhas);
    };
    return { sql, calls };
  };

  it("conta as imagens do dia", async () => {
    const { sql, calls } = falso([{ total: 7 }]);
    expect(await imagensOpenRouterHoje(sql)).toBe(7);
    // a consulta precisa filtrar pelo prefixo, senao somaria a arte da
    // assinatura junto e o teto fecharia cedo demais
    expect(calls[0]).toContain(MARCA_OPENROUTER);
  });

  it("banco fora do ar nao para a producao: conta zero", async () => {
    const sql = () => Promise.reject(new Error("sem conexao"));
    expect(await imagensOpenRouterHoje(sql as never)).toBe(0);
  });

  it("valor estranho vira zero em vez de NaN", async () => {
    expect(await imagensOpenRouterHoje(falso([{ total: "abc" }]).sql)).toBe(0);
    expect(await imagensOpenRouterHoje(falso([{ total: -3 }]).sql)).toBe(0);
    expect(await imagensOpenRouterHoje(falso([]).sql)).toBe(0);
  });

  it("o teto padrao cabe o dia inteiro das oito marcas", () => {
    expect(TETO_OR_DIA_PADRAO).toBeGreaterThanOrEqual(10);
  });
});
