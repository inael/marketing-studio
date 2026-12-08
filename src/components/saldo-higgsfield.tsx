import type { SaldoAssinatura } from "@/server/higgsfield-assinatura";

/**
 * O saldo da ASSINATURA da Higgsfield, que é o que o estúdio gasta.
 *
 * Antes esta caixa falava da carteira de API, e explicava que o crédito do
 * site não valia aqui. Isso deixou de ser verdade em 08/12/2026: o estúdio
 * passou a usar a assinatura, pelo mesmo gateway que a CLI oficial usa. Então
 * o número que aparece aqui é o mesmo que aparece em higgsfield.ai.
 *
 * Quando a credencial vence ou é revogada, esta caixa diz exatamente qual é o
 * conserto, porque é um conserto que não se adivinha: um login numa máquina
 * com navegador. Sem essa frase, a pessoa veria "recusado" e abriria um
 * chamado.
 */
export function SaldoHiggsfield({
  saldo,
  modelo,
}: {
  saldo: SaldoAssinatura;
  modelo: string;
}) {
  const ruim = saldo.precisaLogin || saldo.creditos === 0;

  return (
    <section
      className={`rounded-xl border p-4 ${ruim ? "border-warn/40 bg-warn/10" : "border-line bg-panel"}`}
      aria-label="Assinatura da Higgsfield"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Geração de arte (Higgsfield)</h2>
          <p className={`mt-1 text-[11px] leading-relaxed ${ruim ? "text-warn" : "text-dim"}`}>
            {saldo.resumo}
          </p>
        </div>
        {saldo.creditos !== null && (
          <span className="shrink-0 rounded-md bg-panel2 px-2.5 py-1 text-[11px] font-semibold text-ink">
            {saldo.creditos.toLocaleString("pt-BR")} créditos
            {saldo.plano && <span className="font-normal text-faint"> · {saldo.plano}</span>}
          </span>
        )}
      </div>

      {saldo.precisaLogin && (
        // o conserto, dito inteiro: a assinatura é alcançada por um token que
        // nasce de um login no navegador e depois se renova sozinho
        <div className="mt-3 rounded-md border border-line/60 bg-panel2/40 px-2.5 py-2 text-[10px] leading-relaxed text-faint">
          <p className="text-dim">Para reconectar, numa máquina com navegador:</p>
          <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] text-dim">
            higgsfield auth login{"\n"}npm run hf:adotar
          </pre>
          <p className="mt-1.5">
            O login acontece uma vez só. O que fica guardado renova sozinho, e é por isso que o
            robô das três da manhã continua gerando sem ninguém logado.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {saldo.precisaLogin && (
          <a
            href="https://higgsfield.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[12px] font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            Abrir a Higgsfield
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17 17 7M9 7h8v8" />
            </svg>
          </a>
        )}
        <span className="font-mono text-[10px] text-faint">{modelo}</span>
      </div>
    </section>
  );
}
