"use client";

import { useState, type ReactNode } from "react";

export type AbaMarca = {
  id: string;
  label: string;
  /** o que esta aba resolve, em uma linha */
  desc: string;
  /** aviso no rótulo: número pendente, contagem, estado */
  selo?: { texto: string; alerta?: boolean };
  conteudo: ReactNode;
};

/**
 * A ficha da marca em abas, não numa rolagem infinita.
 *
 * Tudo que configura uma marca vivia empilhado numa página só: logo, cores,
 * dossiê, pilares, horários, conexões, personagens e fontes, um atrás do
 * outro. Em tela cheia dava uma barra de rolagem que não acabava, e o que
 * alguém procurava estava sempre três telas abaixo. Os atalhos de âncora que
 * existiam não resolviam: rolar até um lugar não é o mesmo que estar nele,
 * porque o resto continua ali competindo pela atenção.
 *
 * As abas são por ASSUNTO, na ordem em que a marca é montada: primeiro o que a
 * empresa é (com a logo e as cores, que são a mesma conversa), depois sobre o
 * que ela fala, quando publica, por onde publica, quem aparece e de onde vêm as
 * pautas.
 *
 * Esconde com CSS em vez de desmontar, e isso não é detalhe: a aba da
 * identidade é um formulário, e desmontar os campos ao trocar de aba apagaria
 * o que a pessoa digitou e mandaria o formulário pela metade ao salvar.
 */
export function AbasDaMarca({ abas, inicial }: { abas: AbaMarca[]; inicial?: string }) {
  const primeira = abas[0]?.id ?? "";
  const [atual, setAtual] = useState(
    inicial && abas.some((a) => a.id === inicial) ? inicial : primeira
  );
  const ativa = abas.find((a) => a.id === atual) ?? abas[0];

  return (
    <div className="w-full">
      <div
        role="tablist"
        aria-label="Ajustes da marca"
        className="flex w-full flex-wrap items-stretch overflow-hidden rounded-xl border border-line bg-panel"
      >
        {abas.map((a) => {
          const on = a.id === atual;
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              id={`aba-${a.id}`}
              aria-selected={on}
              aria-controls={`painel-${a.id}`}
              title={a.desc}
              onClick={() => setAtual(a.id)}
              className={`inline-flex min-h-11 items-center gap-2 border-r border-line px-4 text-sm transition-colors last:border-r-0 ${
                on ? "bg-panel2 font-semibold text-ink" : "text-dim hover:bg-panel2/60 hover:text-ink"
              }`}
            >
              {a.label}
              {a.selo && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                    a.selo.alerta
                      ? "bg-warn/15 text-warn"
                      : on
                        ? "bg-ink text-canvas"
                        : "bg-panel2 text-dim"
                  }`}
                >
                  {a.selo.texto}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {ativa && <p className="mt-2 text-xs text-faint">{ativa.desc}</p>}

      {/* Todas montadas, só uma visível: ver a explicação no comentário do
          componente. `hidden` mantém os campos do formulário no DOM. */}
      {abas.map((a) => (
        <div
          key={a.id}
          role="tabpanel"
          id={`painel-${a.id}`}
          aria-labelledby={`aba-${a.id}`}
          hidden={a.id !== atual}
          className="mt-5"
        >
          {a.conteudo}
        </div>
      ))}
    </div>
  );
}
