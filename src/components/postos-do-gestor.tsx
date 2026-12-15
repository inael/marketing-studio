import {
  chaveDaDecisao,
  modoDaDecisao,
  modoDoGestor,
  MODOS_GESTOR,
  ROTULO_DECISAO,
  ROTULO_MODO,
  type Decisao,
} from "@/server/gestor-modo";

/**
 * Uma linha por decisão do gestor, cada uma com seu posto.
 *
 * POR QUE UMA GRADE E NÃO MAIS TRÊS INTERRUPTORES
 *
 * O posto geral resolve o caso comum e continua em cima. Esta grade existe
 * para o caso que o geral não resolve: "ele pode aprovar tudo, menos mandar ao
 * ar". Sem ela a escolha é entre um gestor que publica sozinho e um gestor que
 * não faz nada, e quem tem medo de uma decisão só acaba desligando as onze.
 *
 * Cada linha começa em "segue o geral", de propósito: a grade não é mais uma
 * configuração para manter, é a exceção que você abre quando precisa. Quem
 * nunca entrar aqui continua mexendo numa chave só.
 */

const GRUPOS: { titulo: string; nota: string; decisoes: Decisao[] }[] = [
  {
    titulo: "Produção",
    nota: "mover o card de uma etapa de trabalho para a seguinte. Erro aqui se desfaz arrastando o card de volta.",
    decisoes: ["entrada", "adaptacao", "redacao", "roteiro", "storyboard", "design"],
  },
  {
    titulo: "Revisão e aprovação",
    nota: "os aceites internos. Nada disso vai ao público, mas é o último olhar antes de ir.",
    decisoes: ["revisao_copy", "aprovacao_copy", "revisao_arte", "aprovacao_arte"],
  },
  {
    titulo: "Publicação",
    nota: "a única que o público vê. Desligada aqui, o post fica pronto esperando uma pessoa na tela de aprovação.",
    decisoes: ["publicar"],
  },
];

export function PostosDoGestor({ settings }: { settings: Record<string, string> }) {
  const geral = modoDoGestor(settings);

  return (
    <div className="mt-3 rounded-md border border-line bg-panel2/60 p-3">
      <p className="text-xs font-medium text-ink">Decisão por decisão</p>
      <p className="mt-1 text-[11px] text-faint">
        Cada linha abaixo começa em <strong className="text-dim">segue o geral</strong>, que hoje é{" "}
        <strong className="text-dim">{ROTULO_MODO[geral].curto.toLowerCase()}</strong>. Troque só as
        que precisam ser diferentes.
      </p>

      {GRUPOS.map((g) => (
        <fieldset key={g.titulo} className="mt-3">
          <legend className="text-[11px] font-medium text-ink">{g.titulo}</legend>
          <p className="mb-2 text-[11px] text-faint">{g.nota}</p>
          <ul className="space-y-1.5">
            {g.decisoes.map((d) => {
              const atual = settings[chaveDaDecisao(d)];
              const segue = !(MODOS_GESTOR as readonly string[]).includes(atual ?? "");
              const valendo = modoDaDecisao(settings, d);
              return (
                <li key={d} className="flex items-center gap-3">
                  <label
                    htmlFor={chaveDaDecisao(d)}
                    className="min-w-0 flex-1 text-xs text-dim"
                    title={ROTULO_DECISAO[d].frase}
                  >
                    <span className="text-ink">{ROTULO_DECISAO[d].curto}</span>
                    <span className="ml-2 text-[11px] text-faint">{ROTULO_DECISAO[d].frase}</span>
                  </label>
                  <select
                    id={chaveDaDecisao(d)}
                    name={chaveDaDecisao(d)}
                    defaultValue={segue ? "padrao" : atual}
                    className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-line2"
                  >
                    <option value="padrao">
                      Segue o geral ({ROTULO_MODO[geral].curto.toLowerCase()})
                    </option>
                    {MODOS_GESTOR.map((m) => (
                      <option key={m} value={m}>
                        {ROTULO_MODO[m].curto}
                      </option>
                    ))}
                  </select>
                  {/* o que vale de verdade, já resolvido: sem isto a pessoa
                      precisa cruzar o geral com a exceção de cabeça */}
                  <span
                    className={`w-20 shrink-0 text-right text-[11px] ${
                      valendo === "auto" ? "text-warn" : valendo === "consultor" ? "text-ok" : "text-faint"
                    }`}
                  >
                    {ROTULO_MODO[valendo].curto}
                  </span>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
