import Link from "next/link";
import { DEPARTAMENTOS, type Departamento } from "@/server/workflow";

export type PessoaSala = {
  id: string;
  nome: string;
  /** o cargo escrito, quando houver: "Gestora editorial" em vez de "gestor" */
  papel: string;
  foto: string | null;
  /** true quando é retrato de verdade, e não o bonequinho gerado do nome */
  temFoto: boolean;
  ocupada: number;
};

export type Sala = { dep: Departamento; demandas: number; atrasadas: number; pessoas: PessoaSala[] };

/**
 * Escritório visto de cima, como mapa de jogo.
 *
 * Uma sala por departamento, com piso quadriculado, a bancada e os bonequinhos
 * de quem trabalha ali. Não é enfeite: a sala acende quando tem demanda, fica
 * vermelha quando passou do prazo do ciclo, e cada papel em cima da bancada é
 * uma demanda parada ali. Dá para ver onde o dia travou sem abrir o quadro.
 *
 * Os bonequinhos são gerados do nome (pixel art, sem rede). Quando a persona
 * tiver foto de verdade, ela entra no lugar.
 */
export function Escritorio({ salas }: { salas: Sala[] }) {
  return (
    <section aria-label="Escritório" className="mb-10">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-sm font-semibold text-ink">Escritório</h2>
        <span className="text-xs text-faint">quem está em cada sala e o que tem na mesa agora</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {salas.map((s) => {
          const dep = DEPARTAMENTOS.find((d) => d.key === s.dep)!;
          const vazia = s.demandas === 0;
          const quente = s.atrasadas > 0;

          return (
            <Link
              key={s.dep}
              href={`/workflow?dep=${s.dep}`}
              title={`Abrir o quadro de ${dep.label}`}
              className={`group relative flex min-h-[15rem] flex-col overflow-hidden rounded-xl border transition-colors ${
                quente ? "border-bad/50 hover:border-bad" : vazia ? "border-line hover:border-line2" : "border-line2 hover:border-ink/40"
              }`}
            >
              {/* placa da sala */}
              <div className="flex items-baseline justify-between gap-2 border-b border-line bg-panel px-3 py-2">
                <span className="text-sm font-semibold text-ink">{dep.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                    quente ? "bg-bad/15 text-bad" : vazia ? "bg-panel2 text-faint" : "bg-ok/15 text-ok"
                  }`}
                >
                  {s.demandas}
                </span>
              </div>

              {/* piso: quadriculado de mapa de jogo */}
              <div
                className="relative flex h-[15rem] shrink-0 flex-col justify-end px-3 pb-3 pt-4"
                style={{
                  backgroundColor: "var(--panel2, #16161a)",
                  backgroundImage:
                    "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
                  backgroundSize: "22px 22px",
                  color: "rgba(127,127,140,0.13)",
                }}
              >
                {/* a turma, de pé no piso */}
                {/* área da turma com altura fixa: a bancada fica na mesma linha em todas as salas */}
                <div className="relative z-10 flex min-h-[9.5rem] flex-wrap content-end items-end justify-center gap-x-1 gap-y-2 pb-3">
                  {s.pessoas.length === 0 ? (
                    // "sala vazia" dizia que ninguém trabalha ali, quando o que
                    // havia era ninguém lotado ali. A frase agora aponta para a
                    // configuração, que é onde isso se resolve.
                    <span className="pb-6 text-center text-[11px] text-faint">
                      ninguém lotado aqui
                      <br />
                      <span className="text-[10px]">defina a lotação abaixo</span>
                    </span>
                  ) : (
                    s.pessoas.map((p) => (
                      <span key={p.id} className="flex w-14 flex-col items-center" title={`${p.nome} · ${p.papel}${p.ocupada ? ` · ${p.ocupada} na mão` : " · livre"}`}>
                        <span className="relative">
                          {/* Foto de verdade é recortada em círculo e não leva
                              pixelado: o filtro existe para o bonequinho de 24px
                              não ficar borrado ao crescer, e aplicado num
                              retrato ele faz a pessoa parecer um sprite. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.foto ?? ""}
                            alt=""
                            className={
                              p.temFoto
                                ? "h-12 w-12 rounded-full border border-line2 object-cover"
                                : "h-12 w-12 [image-rendering:pixelated]"
                            }
                            style={{ filter: "drop-shadow(0 2px 0 rgba(0,0,0,0.35))" }}
                          />
                          {p.ocupada > 0 && (
                            <span className="absolute -right-1 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-[9px] font-bold leading-none text-canvas">
                              {p.ocupada}
                            </span>
                          )}
                        </span>
                        {/* sombra no chão: sem ela o boneco parece flutuar */}
                        <span aria-hidden className="-mt-1 h-1.5 w-8 rounded-full bg-black/35 blur-[2px]" />
                        <span className="mt-1 w-full truncate text-center text-[10px] leading-tight text-dim">
                          {p.nome.split(" ")[0]}
                        </span>
                      </span>
                    ))
                  )}
                </div>

                {/* a bancada, com uma folha por demanda parada na sala */}
                <div className="relative z-10 rounded-md border border-line2 bg-panel px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    {s.demandas === 0 ? (
                      <span className="text-[10px] text-faint">bancada limpa</span>
                    ) : (
                      <>
                        {Array.from({ length: Math.min(s.demandas, 8) }).map((_, i) => (
                          <span
                            key={i}
                            aria-hidden
                            className={`h-4 w-3 rounded-[2px] border ${
                              i < s.atrasadas ? "border-bad/60 bg-bad/30" : "border-line2 bg-panel2"
                            }`}
                          />
                        ))}
                        {s.demandas > 8 && <span className="text-[10px] text-faint">+{s.demandas - 8}</span>}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex-1 border-t border-line bg-panel px-3 py-2">
                <p className="text-[11px] leading-relaxed text-faint">{dep.descricao}</p>
                {quente && <p className="mt-0.5 text-[11px] font-medium text-bad">{s.atrasadas} fora do prazo</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
