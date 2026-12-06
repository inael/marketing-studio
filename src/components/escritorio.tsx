import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { DEPARTAMENTOS, type Departamento } from "@/server/workflow";

export type PessoaSala = {
  id: string;
  nome: string;
  papel: string;
  foto: string | null;
  ocupada: number;
};

export type Sala = { dep: Departamento; demandas: number; atrasadas: number; pessoas: PessoaSala[] };

const COR_PAPEL: Record<string, string> = { gestor: "#fbbf24", analista: "#60a5fa" };

/**
 * Escritório virtual: uma sala por departamento, com quem trabalha nela e o que
 * está em cima da mesa agora.
 *
 * É a leitura do desenho da operação — empresa, departamentos, quem executa e
 * o gerente que aprova — e não um enfeite: a sala acende quando tem demanda
 * parada e fica vermelha quando passou do prazo do ciclo, então dá para ver
 * onde o dia está travado sem abrir o quadro.
 */
export function Escritorio({ salas }: { salas: Sala[] }) {
  return (
    <section aria-label="Escritório" className="mb-10">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-sm font-semibold text-ink">Escritório</h2>
        <span className="text-xs text-faint">quem está em cada departamento e o que tem na mesa agora</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {salas.map((s) => {
          const dep = DEPARTAMENTOS.find((d) => d.key === s.dep)!;
          const vazia = s.demandas === 0;
          return (
            <Link
              key={s.dep}
              href={`/workflow?dep=${s.dep}`}
              title={`Abrir o quadro de ${dep.label}`}
              className={`group relative flex min-h-[11rem] flex-col gap-3 overflow-hidden rounded-xl border p-4 transition-colors ${
                s.atrasadas > 0
                  ? "border-bad/40 bg-bad/5 hover:border-bad/60"
                  : vazia
                    ? "border-line bg-panel hover:border-line2"
                    : "border-line2 bg-panel hover:border-ink/40"
              }`}
            >
              {/* a "porta" da sala: faixa que acende quando tem trabalho ali */}
              <span
                aria-hidden
                className={`absolute inset-x-0 top-0 h-1 ${
                  s.atrasadas > 0 ? "bg-bad" : vazia ? "bg-line" : "bg-ok"
                }`}
              />

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{dep.label}</span>
                <span className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] font-medium text-dim">
                  {s.demandas} {s.demandas === 1 ? "demanda" : "demandas"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-faint">{dep.descricao}</p>

              <div className="mt-auto">
                {s.pessoas.length === 0 ? (
                  <span className="text-xs text-faint">sala sem gente cadastrada</span>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {s.pessoas.map((p) => (
                      <li key={p.id} className="relative">
                        <Avatar
                          src={p.foto}
                          nome={p.nome}
                          cor={COR_PAPEL[p.papel] ?? "#6a6a72"}
                          size={34}
                          title={`${p.nome} · ${p.papel}${p.ocupada ? ` · ${p.ocupada} na mão` : " · livre"}`}
                          className="border border-line"
                        />
                        {p.ocupada > 0 && (
                          <span
                            aria-hidden
                            className="absolute -bottom-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-[9px] font-bold leading-none text-canvas"
                          >
                            {p.ocupada}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {s.atrasadas > 0 && (
                <span className="text-[11px] font-medium text-bad">{s.atrasadas} fora do prazo</span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
