// Em que posto o gestor por IA está trabalhando. Sem dependência nenhuma, de
// propósito: o card é componente de cliente e precisa do tipo e dos rótulos.

export const MODOS_GESTOR = ["off", "consultor", "auto"] as const;
export type ModoGestor = (typeof MODOS_GESTOR)[number];

/**
 * Três postos, não dois.
 *
 * A chave antiga era booleana e escondia a posição mais útil: o gestor olha
 * cada card, escreve o que faria e por que, e espera você julgar. Entre "faz
 * tudo sozinho" e "não faz nada" existe "me diz o que você acha" — e é nessa
 * posição que se aprende se dá para confiar nele no automático.
 */
export const ROTULO_MODO: Record<ModoGestor, { curto: string; frase: string }> = {
  off: {
    curto: "Desligado",
    frase: "não olha card nenhum: cada decisão espera uma pessoa",
  },
  consultor: {
    curto: "Consultor",
    frase: "analisa cada card e recomenda, mas quem decide é você",
  },
  auto: {
    curto: "Automático",
    frase: "decide sozinho quando o tempo do card vence",
  },
};

/**
 * O modo que vale, lido da config.
 *
 * `gestor_modo` manda. Quando ele não existe (workspace que vem de antes dos
 * três postos), a chave booleana antiga ainda responde: ligada virava
 * automático, e é isso que ela significava. Ler as duas evita que alguém que
 * tinha a automação ligada acorde com ela desligada depois do deploy.
 */
export function modoDoGestor(settings: Record<string, string>): ModoGestor {
  const m = settings.gestor_modo;
  if ((MODOS_GESTOR as readonly string[]).includes(m ?? "")) return m as ModoGestor;
  return settings.auto_aprovar_no_prazo === "on" ? "auto" : "off";
}
