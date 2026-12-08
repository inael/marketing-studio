"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

export type ResumoPendencias = {
  feitos: number;
  total: number;
  essenciaisPendentes: number;
  proximos: { chave: string; titulo: string; porque: string; href: string; acao: string; detalhe?: string }[];
};

const CHAVE_SESSAO = "ms.comecar.visto";
const CHAVE_DISPENSA = "ms.comecar.dispensado";

/**
 * Passo a passo que aparece ao entrar, enquanto faltar algo essencial.
 *
 * Abre uma vez por sessão do navegador, não a cada navegação: o layout do app
 * roda em toda página, e um aviso que reaparece a cada clique vira ruído que a
 * pessoa aprende a fechar sem ler. "Depois" silencia pelo resto do dia, e some
 * de vez quando o essencial estiver pronto. A tela /comecar segue acessível.
 */
export function AvisoPendencias({ resumo }: { resumo: ResumoPendencias }) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (resumo.essenciaisPendentes === 0) return;
    try {
      if (sessionStorage.getItem(CHAVE_SESSAO) === "1") return;
      const ate = localStorage.getItem(CHAVE_DISPENSA);
      if (ate && Date.now() < Number(ate)) return;
      sessionStorage.setItem(CHAVE_SESSAO, "1");
      // A decisão depende de sessionStorage, que não existe no servidor: abrir
      // já no primeiro render faria o HTML do servidor divergir do cliente.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAberto(true);
    } catch {
      // armazenamento bloqueado: não insiste, para não abrir em toda página
    }
  }, [resumo.essenciaisPendentes]);

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aberto]);

  if (!aberto || typeof document === "undefined") return null;

  function depois() {
    try {
      localStorage.setItem(CHAVE_DISPENSA, String(Date.now() + 24 * 3600 * 1000));
    } catch {}
    setAberto(false);
  }

  const pct = Math.round((resumo.feitos / Math.max(1, resumo.total)) * 100);

  // Portal no <body>: dentro do conteúdo, este overlay fixo era recortado pelo
  // overflow-x-clip do <main> (clip corta descendente fixed) e aparecia cortado
  // do lado do menu.
  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Primeiros passos">
      {/* o fundo não tem o realce de hover do resto dos botões (senão a tela inteira fica colorida) */}
      <button type="button" aria-label="Fechar" onClick={() => setAberto(false)} className="absolute inset-0 bg-black/60" style={{ boxShadow: "none" }} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl">
        <header className="border-b border-line px-6 py-5">
          <h2 className="font-display text-lg font-semibold text-ink">Falta pouco para o estúdio rodar sozinho</h2>
          <p className="mt-1 text-xs text-dim">
            {resumo.feitos} de {resumo.total} itens prontos ·{" "}
            <span className="font-medium text-warn">
              {resumo.essenciaisPendentes} {resumo.essenciaisPendentes === 1 ? "essencial pendente" : "essenciais pendentes"}
            </span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-panel2">
            <div className="h-full rounded-full bg-warn" style={{ width: `${pct}%` }} />
          </div>
        </header>

        {/* cada item é separado por uma linha fina e tem o mesmo espaço em cima e embaixo */}
        <ol className="divide-y divide-line2 px-6">
          {resumo.proximos.map((p, i) => (
            <li key={p.chave} className="flex items-start gap-4 py-4 first:pt-5 last:pb-5">
              <span aria-hidden className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-warn text-[11px] font-bold text-canvas">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink">{p.titulo}</div>
                <p className="mt-1 text-xs leading-relaxed text-faint">{p.porque}</p>
                {p.detalhe && <p className="mt-2 text-xs leading-relaxed text-dim">Falta: {p.detalhe}</p>}
              </div>
              {/* botão com largura fixa: fica na mesma coluna em todos os itens */}
              <Link
                href={p.href}
                onClick={() => setAberto(false)}
                className="mt-0.5 inline-flex h-8 w-36 shrink-0 items-center justify-center rounded-md border border-line text-xs text-dim transition-colors hover:text-ink"
              >
                {p.acao}
              </Link>
            </li>
          ))}
        </ol>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-6 py-4">
          <button type="button" onClick={depois} className="text-xs text-faint transition-colors hover:text-dim">
            Depois, me lembre amanhã
          </button>
          <Link
            href="/comecar"
            onClick={() => setAberto(false)}
            className="inline-flex min-h-9 items-center rounded-lg bg-ink px-4 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            Ver o passo a passo
          </Link>
        </footer>
      </div>
    </div>,
    document.body
  );
}
