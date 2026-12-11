"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { definirGestorIA } from "@/app/(app)/workflow/actions";

/**
 * A chave do gestor por IA, com cara.
 *
 * Por que um retrato e não só um switch: a pergunta que o quadro precisa
 * responder de longe é "tem alguém trabalhando aqui?". Um checkbox cinza entre
 * outros controles não responde isso; um rosto apagado responde antes de
 * qualquer leitura. Ligado ele sorri e ganha cor, desligado fica cinza e
 * emburrado — a mesma informação que o texto dá, mas pela periferia do olho.
 *
 * O estado muda na tela antes da resposta do servidor. Chave que demora a
 * reagir é chave que a pessoa clica duas vezes; se der erro, o rosto volta
 * ao que era e o motivo aparece escrito.
 */
export function GestorChave({
  ligado,
  retratoFeliz,
  retratoTriste,
  aguardando,
}: {
  ligado: boolean;
  retratoFeliz: string;
  retratoTriste: string;
  /** quantos cards estão parados esperando alguém decidir */
  aguardando: number;
}) {
  const [on, setOn] = useState(ligado);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  function alternar() {
    const alvo = !on;
    setOn(alvo);
    setErro(null);
    startTransition(async () => {
      const r = await definirGestorIA(alvo);
      if (!r.ok) {
        setOn(!alvo);
        setErro(r.error ?? "não deu para mudar a chave");
      }
    });
  }

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
        on ? "border-ok/40 bg-ok/5" : "border-line bg-panel"
      }`}
    >
      <Image
        src={on ? retratoFeliz : retratoTriste}
        alt=""
        aria-hidden
        width={40}
        height={40}
        unoptimized
        className={`h-10 w-10 shrink-0 rounded-lg bg-panel2 transition-all duration-300 ${
          on ? "grayscale-0 opacity-100" : "grayscale opacity-60"
        }`}
      />

      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink">Gestor por IA</p>
        <p className="text-[11px] leading-snug text-faint">
          {on ? (
            <>decide sozinho quando o tempo do card vence</>
          ) : aguardando > 0 ? (
            <>
              desligado ·{" "}
              <span className="text-warn">
                {aguardando} {aguardando === 1 ? "card parado" : "cards parados"}
              </span>
            </>
          ) : (
            <>desligado: cada card espera uma pessoa</>
          )}
        </p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Gestor por IA decide sozinho quando o tempo do card vence"
        onClick={alternar}
        disabled={pendente}
        className={`relative ml-1 h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-60 ${
          on ? "border-ok/50 bg-ok/80" : "border-line2 bg-panel2"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-canvas shadow transition-[left] duration-200 ${
            on ? "left-[22px]" : "left-0.5"
          }`}
          style={{ height: 18, width: 18 }}
        />
      </button>

      {erro && (
        <p role="alert" className="text-[11px] text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}
