import Link from "next/link";

// Passo a passo da marca: diz a ordem certa e o que falta em cada etapa.
// Sem isso, a pessoa abre a ficha e não sabe por onde começar.
export function PassoAPassoMarca({ igConectado, temHorario }: { igConectado: boolean; temHorario: boolean }) {
  const producaoLiberada = igConectado && temHorario;
  const passos = [
    {
      titulo: "Conectar a conta do Instagram",
      feito: igConectado,
      ancora: "#conta",
      acao: "Conectar",
      detalhe: "Sem conta, o post é escrito e aprovado, mas não sai.",
    },
    {
      titulo: "Definir os horários de publicação",
      feito: temHorario,
      ancora: "#horarios",
      acao: "Definir horários",
      detalhe: "Sem horário, o agendamento automático não acha vaga.",
    },
    {
      titulo: "Produção liberada",
      feito: producaoLiberada,
      ancora: "#identidade",
      acao: "Ver a ficha",
      detalhe: producaoLiberada
        ? "A marca já recebe conteúdo automaticamente."
        : "Libera quando os passos 1 e 2 estiverem prontos.",
    },
  ];

  return (
    <section aria-label="Passo a passo da marca" className="mb-8 rounded-xl border border-line bg-panel p-5">
      <h2 className="text-sm font-semibold text-ink">Passo a passo</h2>
      <p className="mt-0.5 text-xs text-faint">Faça na ordem. Cada etapa diz o que falta e leva direto até ela.</p>
      <ol className="mt-4 divide-y divide-line2">
        {passos.map((p, i) => (
          <li key={p.titulo} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
            <span
              aria-hidden
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                p.feito ? "bg-ok text-canvas" : "bg-warn text-canvas"
              }`}
            >
              {p.feito ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">{p.titulo}</div>
              <p className="mt-0.5 text-xs text-faint">{p.detalhe}</p>
            </div>
            <Link
              href={p.ancora}
              className="inline-flex h-8 w-40 shrink-0 items-center justify-center rounded-md border border-line text-xs text-dim transition-colors hover:text-ink"
            >
              {p.feito ? "Revisar" : p.acao}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
