"use client";

import { useEffect, useState, type ReactNode } from "react";

export type PainelConfig = {
  id: string;
  label: string;
  /** ids das seções dentro do painel; um link #id abre a aba certa */
  ancoras: string[];
  /** false = tem algo faltando (bolinha em aviso) */
  ok: boolean;
  conteudo: ReactNode;
};

/**
 * Abas das seções de Configurações. Todos os painéis continuam montados
 * (só o atributo hidden muda), então os campos seguem no formulário ao salvar.
 */
export function ConfigAbas({ paineis }: { paineis: PainelConfig[] }) {
  const [ativo, setAtivo] = useState(paineis[0]?.id ?? "");

  useEffect(() => {
    function irParaHash() {
      const alvo = window.location.hash.slice(1);
      if (!alvo) return;
      const painel = paineis.find((p) => p.ancoras.includes(alvo));
      if (!painel) return;
      setAtivo(painel.id);
      setTimeout(() => document.getElementById(alvo)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }
    irParaHash();
    window.addEventListener("hashchange", irParaHash);
    return () => window.removeEventListener("hashchange", irParaHash);
  }, [paineis]);

  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Seções de configuração"
        className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1.5"
      >
        {paineis.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={ativo === p.id}
            aria-controls={`painel-${p.id}`}
            onClick={() => setAtivo(p.id)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm transition-colors ${
              ativo === p.id ? "bg-panel2 text-ink shadow-sm" : "text-dim hover:text-ink"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${p.ok ? "bg-ok" : "bg-warn"}`} aria-hidden />
            {p.label}
          </button>
        ))}
      </div>

      {paineis.map((p) => (
        <div
          key={p.id}
          id={`painel-${p.id}`}
          role="tabpanel"
          hidden={ativo !== p.id}
          className="space-y-8"
        >
          {p.conteudo}
        </div>
      ))}
    </div>
  );
}
