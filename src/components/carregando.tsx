"use client";

import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { useLinkStatus } from "next/link";

/**
 * O disco girando, no meio da tela.
 *
 * Serve tanto ao fallback de rota (`loading.tsx`) quanto ao aviso de
 * navegação, para que os dois carregamentos pareçam a mesma coisa. Dois
 * indicadores diferentes para a mesma espera fazem o app parecer dois apps.
 */
export function TelaCarregando({ texto = "carregando" }: { texto?: string }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <span
          aria-hidden
          className="h-8 w-8 animate-spin rounded-full border-2 border-line2 border-t-ink"
        />
        <p className="text-xs text-faint">{texto}</p>
      </div>
    </div>
  );
}

/**
 * Aviso de que a tela está trocando.
 *
 * Precisa viver DENTRO de um `<Link>`: é a regra do `useLinkStatus` no Next 16
 * (ver node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-link-status.md).
 * Por isso é um componente que se planta em cada link do menu, e não um só
 * pendurado no layout.
 *
 * O overlay sai por portal no body porque o `<main>` usa `overflow-x-clip`,
 * que recorta elementos `fixed` descendentes: sem o portal, a camada
 * apareceria presa dentro da coluna de conteúdo em vez de cobrir a tela.
 *
 * A espera de 120ms antes de aparecer é deliberada. Navegação já prefetchada
 * termina em poucos milissegundos, e um flash de spinner nesse caso faz o app
 * parecer mais lento do que é, não mais responsivo.
 */
export function AvisoDeNavegacao() {
  const { pending } = useLinkStatus();
  const [montado, setMontado] = useState(false);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => setMontado(true), []);

  useEffect(() => {
    if (!pending) {
      setVisivel(false);
      return;
    }
    const t = setTimeout(() => setVisivel(true), 120);
    return () => clearTimeout(t);
  }, [pending]);

  if (!visivel || !montado || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-label="carregando a página"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-canvas/70"
    >
      <span
        aria-hidden
        className="h-10 w-10 animate-spin rounded-full border-2 border-line2 border-t-ink"
      />
    </div>,
    document.body
  );
}
