import { fmtDate } from "@/lib/ui";
import type { EstadoApi } from "@/server/higgsfield-saldo";

/**
 * O estado da conta de API da Higgsfield.
 *
 * Não mostra um número de créditos porque a API não expõe esse número: a
 * referência dela só tem status, cancelar e excluir requisição. Um número
 * inventado aqui seria pior que o vazio, porque alguém o usaria para decidir.
 *
 * O que aparece é o que se sabe: se a chave vale, quanto custa uma imagem
 * nesta conta, e se a última tentativa de gerar foi recusada por falta de
 * saldo. E, acima de tudo, a distinção que mais confunde: o crédito do app web
 * da Higgsfield não abastece esta chave.
 */
export function SaldoHiggsfield({ estado }: { estado: EstadoApi }) {
  const ruim = !estado.configurado || !estado.chaveValida || Boolean(estado.semSaldoDesde);

  return (
    <section
      className={`rounded-xl border p-4 ${ruim ? "border-warn/40 bg-warn/10" : "border-line bg-panel"}`}
      aria-label="Conta de API da Higgsfield"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Geração de imagem (Higgsfield)</h2>
          <p className={`mt-1 text-[11px] leading-relaxed ${ruim ? "text-warn" : "text-dim"}`}>
            {estado.resumo}
          </p>
        </div>
        {estado.custoPorImagem && (
          <span className="shrink-0 rounded-md bg-panel2 px-2.5 py-1 text-[11px] text-dim">
            US$ {estado.custoPorImagem} por imagem
            {estado.creditoPorImagem && (
              <span className="text-faint"> · {estado.creditoPorImagem} créd.</span>
            )}
          </span>
        )}
      </div>

      {estado.semSaldoDesde && (
        <p className="mt-2 text-[11px] text-dim">
          A última geração foi recusada em {fmtDate(estado.semSaldoDesde)}. O aviso some sozinho
          na primeira que der certo.
        </p>
      )}

      {/* A confusão que mais custa tempo: são duas carteiras com o mesmo nome. */}
      <p className="mt-2 rounded-md border border-line/60 bg-panel2/40 px-2.5 py-2 text-[10px] leading-relaxed text-faint">
        São duas carteiras diferentes. O plano e os créditos de{" "}
        <span className="text-dim">higgsfield.ai</span>, incluindo os modelos "365 Unlimited",
        valem para o site e para o MCP. Este estúdio usa a{" "}
        <span className="text-dim">chave de API</span>, que tem saldo próprio e se recarrega em
        cloud.higgsfield.ai. Recarregar no site não abastece a chave.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {estado.onde && (
          <a
            href={estado.onde}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[12px] font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            Recarregar a API
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17 17 7M9 7h8v8" />
            </svg>
          </a>
        )}
        {estado.modelo && (
          <span className="font-mono text-[10px] text-faint">{estado.modelo}</span>
        )}
      </div>
    </section>
  );
}
