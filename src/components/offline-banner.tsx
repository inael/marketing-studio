"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// M40: aviso quando a conexao cai. Mostra que o texto fica no aparelho e, ao voltar
// a conexao, avisa se ha texto guardado esperando para ser enviado.
// Pode ser fechado com o X; ele volta a aparecer na proxima queda de conexao.
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [fechado, setFechado] = useState(false);

  useEffect(() => {
    const up = () => {
      const off = !navigator.onLine;
      setOffline(off);
      try {
        setGuardado(Boolean(localStorage.getItem("ms_rascunho_legenda")?.trim()));
      } catch {
        setGuardado(false);
      }
    };
    const caiu = () => {
      setFechado(false);
      up();
    };
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", caiu);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", caiu);
    };
  }, []);

  if (fechado) return null;

  if (offline) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 items-start gap-3 rounded-lg bg-warn px-4 py-3 text-xs font-medium text-black shadow-lg"
      >
        <span className="flex-1">
          Sem conexão. A tela continua aqui; o que você escrever fica no aparelho até a conexão voltar.
        </span>
        <button
          type="button"
          onClick={() => setFechado(true)}
          aria-label="Fechar aviso"
          className="-my-1 -mr-2 rounded px-2 text-base leading-none hover:bg-black/10"
        >
          ×
        </button>
      </div>
    );
  }
  if (guardado) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 items-center justify-between gap-3 rounded-lg bg-info px-4 py-3 text-xs font-medium text-white shadow-lg"
      >
        <span>Você tem texto guardado neste aparelho.</span>
        <div className="flex items-center gap-3">
          <Link href="/criar" className="underline">Continuar</Link>
          <button
            type="button"
            onClick={() => setFechado(true)}
            aria-label="Fechar aviso"
            className="-my-1 -mr-2 rounded px-2 text-base leading-none hover:bg-white/10"
          >
            ×
          </button>
        </div>
      </div>
    );
  }
  return null;
}
