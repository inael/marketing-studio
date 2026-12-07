import Link from "next/link";
import { levantarPendencias } from "@/server/pendencias";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ComecarPage() {
  const { passos, feitos, total, essenciaisPendentes } = await levantarPendencias();
  const pct = Math.round((feitos / total) * 100);
  // a fila: pendentes primeiro, essenciais na frente; o que já está pronto desce
  const ordem = [...passos].sort((a, b) => {
    if (a.feito !== b.feito) return a.feito ? 1 : -1;
    if (a.essencial !== b.essencial) return a.essencial ? -1 : 1;
    return 0;
  });
  const proximo = ordem.find((p) => !p.feito) ?? null;

  return (
    <>
      <PageHeader
        title="Primeiros passos"
        subtitle="O que ainda falta para o estúdio publicar sozinho, na ordem em que trava o trabalho."
      />

      <div className="mb-8 rounded-xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-display text-2xl font-semibold text-ink">
            {feitos}
            <span className="text-base text-faint"> de {total} prontos</span>
          </span>
          {essenciaisPendentes > 0 ? (
            <span className="rounded-md border border-warn/40 bg-warn/10 px-2 py-1 text-xs font-medium text-warn">
              {essenciaisPendentes} {essenciaisPendentes === 1 ? "item essencial pendente" : "itens essenciais pendentes"}
            </span>
          ) : (
            <span className="rounded-md border border-ok/40 bg-ok/10 px-2 py-1 text-xs font-medium text-ok">
              o essencial está pronto
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Configuração concluída"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-panel2"
        >
          <div
            className={`h-full rounded-full ${essenciaisPendentes > 0 ? "bg-warn" : "bg-ok"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {proximo && (
          <p className="mt-3 text-xs text-dim">
            Próximo: <span className="font-medium text-ink">{proximo.titulo}</span>. {proximo.porque}
          </p>
        )}
      </div>

      <ol className="space-y-3">
        {ordem.map((p, i) => (
          <li
            key={p.chave}
            className={`flex min-h-[7.5rem] flex-wrap items-start gap-4 rounded-xl border p-4 ${
              p.feito ? "border-line bg-panel/50" : p.essencial ? "border-warn/40 bg-panel" : "border-line bg-panel"
            }`}
          >
            <span
              aria-hidden
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                p.feito ? "bg-ok/15 text-ok" : p.essencial ? "bg-warn text-canvas" : "bg-panel2 text-dim"
              }`}
            >
              {p.feito ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-4 w-4" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12.5 4 4 10-10" />
                </svg>
              ) : (
                i + 1
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className={`text-sm font-semibold ${p.feito ? "text-dim" : "text-ink"}`}>{p.titulo}</span>
                {!p.feito && p.essencial && (
                  <span className="rounded bg-warn/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warn">
                    essencial
                  </span>
                )}
                {p.feito && <span className="text-[11px] text-ok">pronto</span>}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-faint">{p.porque}</p>
              {!p.feito && p.detalhe && <p className="mt-1 text-xs text-dim">Falta: {p.detalhe}</p>}
            </div>

            {!p.feito && (
              <Link
                href={p.href}
                className="ml-auto inline-flex min-h-9 w-44 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
              >
                {p.acao}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
