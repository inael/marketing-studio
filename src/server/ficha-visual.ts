// A ficha visual: os ângulos do influencer e os ambientes da empresa.
//
// Com uma foto só, cada peça gerada devolvia um rosto um pouco diferente, e a
// "mesma pessoa" deixava de ser reconhecível entre um post e outro, que é o
// ponto inteiro de manter um personagem fixo. E sem foto do lugar, a pessoa
// aparecia num escritório inventado pelo gerador, nunca no da empresa.
//
// Sem dependência de banco, para o prompt ser testável.

export const ANGULOS = [
  "rosto_frente",
  "rosto_perfil_esq",
  "rosto_perfil_dir",
  "rosto_diagonal",
  "corpo_frente",
  "corpo_lateral_esq",
  "corpo_lateral_dir",
  "corpo_costas",
] as const;

export type Angulo = (typeof ANGULOS)[number];

export const ROTULO_ANGULO: Record<Angulo, string> = {
  rosto_frente: "Rosto de frente",
  rosto_perfil_esq: "Perfil esquerdo",
  rosto_perfil_dir: "Perfil direito",
  rosto_diagonal: "Rosto em diagonal",
  corpo_frente: "Corpo de frente",
  corpo_lateral_esq: "Corpo de lado (esq.)",
  corpo_lateral_dir: "Corpo de lado (dir.)",
  corpo_costas: "Corpo de costas",
};

/**
 * Os três ângulos que sustentam a semelhança.
 *
 * Um rosto de frente e um perfil dão ao gerador a largura e a profundidade do
 * rosto; o corpo inteiro dá a proporção. Com esses três a pessoa já se
 * reconhece entre uma peça e outra. Os outros cinco refinam, e é por isso que
 * a tela cobra estes e só sugere o resto: exigir oito faria ninguém terminar
 * nenhuma ficha.
 */
export const ANGULOS_ESSENCIAIS: Angulo[] = ["rosto_frente", "rosto_perfil_dir", "corpo_frente"];

export type Foto = { angulo: Angulo; url: string };

export type EstadoFicha = {
  /** quantos ângulos têm foto */
  preenchidos: number;
  total: number;
  /** os essenciais que ainda faltam */
  faltamEssenciais: Angulo[];
  /** dá para gerar com semelhança confiável? */
  utilizavel: boolean;
};

export function estadoDaFicha(fotos: Foto[]): EstadoFicha {
  const tem = new Set(fotos.filter((f) => f.url).map((f) => f.angulo));
  const faltamEssenciais = ANGULOS_ESSENCIAIS.filter((a) => !tem.has(a));
  return {
    preenchidos: tem.size,
    total: ANGULOS.length,
    faltamEssenciais,
    utilizavel: faltamEssenciais.length === 0,
  };
}

export type Local = {
  url: string;
  legenda: string | null;
};

/**
 * O trecho de prompt que descreve onde a cena acontece.
 *
 * Devolve string vazia quando não há local cadastrado, de propósito: inventar
 * "num escritório moderno" é o que já acontecia e é o que faz toda peça
 * parecer banco de imagens. Sem lugar real, melhor não dizer nada e deixar a
 * cena mandar.
 */
export function trechoDoLocal(locais: Local[]): string {
  const uteis = locais.filter((l) => l.url);
  if (uteis.length === 0) return "";
  const nomes = uteis
    .map((l) => l.legenda?.trim())
    .filter((x): x is string => Boolean(x));
  if (nomes.length === 0) {
    return "LOCAL: o ambiente real da empresa, conforme as fotos de referência enviadas.";
  }
  return `LOCAL: o ambiente real da empresa (${nomes.join(", ")}), conforme as fotos de referência enviadas.`;
}

/**
 * O trecho que manda manter a mesma pessoa.
 *
 * Cita quantos ângulos existem porque o gerador trata "referência" com mais
 * peso quando sabe que há um conjunto, e porque quem lê o prompt depois
 * entende por que a semelhança saiu boa ou ruim.
 */
export function trechoDaFicha(fotos: Foto[], nome: string): string {
  const e = estadoDaFicha(fotos);
  if (e.preenchidos === 0) return "";
  return (
    `PESSOA: ${nome}, a mesma de sempre. Use as ${e.preenchidos} fotos de referência ` +
    `(${fotos.map((f) => ROTULO_ANGULO[f.angulo].toLowerCase()).join(", ")}) ` +
    `para manter rosto, cabelo, tom de pele e proporção idênticos aos das peças anteriores.`
  );
}
