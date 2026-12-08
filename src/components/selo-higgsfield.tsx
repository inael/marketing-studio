"use client";

import { useState } from "react";
import Link from "next/link";
import type { EstadoSessao } from "@/server/higgsfield-assinatura";

const COMANDOS = "higgsfield auth login\nnpm run hf:adotar";

/**
 * Indicador da sessão com a Higgsfield, no cabeçalho.
 *
 * Conectada: vira um link discreto para o Consumo, com ponto verde. Caída:
 * vira botão e abre o conserto, porque é um conserto que ninguém adivinha.
 *
 * POR QUE O BOTÃO NÃO FAZ O LOGIN SOZINHO
 *
 * O login é OAuth PKCE da Higgsfield, e o `redirect_uri` registrado é
 * `http://localhost:8765/callback`. Quem escuta nessa porta é a CLI, na
 * máquina da pessoa. Um botão no site hospedado seria recusado pela própria
 * Higgsfield, então o honesto é entregar o comando pronto para copiar em vez
 * de um botão que falha.
 *
 * Isso acontece raramente: o token renova sozinho, e só um logout ou uma
 * revogação exige repetir.
 */
export function SeloHiggsfield({ estado }: { estado: EstadoSessao }) {
  const [aberto, setAberto] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(COMANDOS);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // sem permissão de área de transferência: o texto está à vista para
      // seleção manual, então não vale alarmar
    }
  }

  const icone = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-[18px] w-[18px]">
      <path d="M4 16.5 9 10l3.5 4.2L15 11l5 5.5z" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="8.5" cy="7" r="1.6" strokeWidth="1.6" />
      <rect x="3" y="4" width="18" height="16" rx="2.5" strokeWidth="1.6" />
    </svg>
  );

  const ponto = (
    <span
      className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas ${
        estado.ativa ? "bg-ok" : "bg-warn"
      }`}
    />
  );

  if (estado.ativa) {
    return (
      <Link
        href="/consumo"
        title={estado.motivo}
        aria-label={estado.motivo}
        className="relative grid h-10 w-10 place-items-center rounded-lg text-dim transition-colors hover:bg-panel2 hover:text-ink"
      >
        {icone}
        {ponto}
      </Link>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title={estado.motivo}
        aria-label={`${estado.motivo}. Abrir instruções para reconectar.`}
        aria-expanded={aberto}
        className="relative grid h-10 w-10 place-items-center rounded-lg text-warn transition-colors hover:bg-warn/10"
      >
        {icone}
        {ponto}
      </button>

      {aberto && (
        <div
          role="dialog"
          aria-label="Reconectar a Higgsfield"
          className="absolute right-0 top-12 z-50 w-[320px] rounded-xl border border-line bg-panel p-3.5 shadow-xl"
        >
          <p className="text-[12px] font-semibold text-ink">Higgsfield desconectada</p>
          <p className="mt-1 text-[11px] leading-relaxed text-dim">{estado.motivo}</p>
          <p className="mt-2.5 text-[11px] leading-relaxed text-dim">
            Sem ela a arte não é gerada. Rode numa máquina com navegador:
          </p>
          <pre className="mt-1.5 overflow-x-auto rounded-md bg-panel2 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-ink">
            {COMANDOS}
          </pre>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={copiar}
              className="inline-flex min-h-8 items-center rounded-lg bg-ink px-3 text-[12px] font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              {copiado ? "Copiado" : "Copiar comandos"}
            </button>
            <Link href="/consumo" className="text-[11px] text-dim underline hover:text-ink">
              ver detalhes
            </Link>
          </div>
          <p className="mt-2.5 text-[10px] leading-relaxed text-faint">
            O login vale por tempo indeterminado: o que fica guardado renova sozinho. Por isso não
            há botão aqui — a Higgsfield só aceita o retorno do login na máquina que o começou.
          </p>
        </div>
      )}
    </div>
  );
}
