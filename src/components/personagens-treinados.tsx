"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { copiarRetratosAction } from "@/app/(app)/marcas/actions";

export type RostoTreinado = {
  id: string;
  nome: string;
  foto: string | null;
  soulTipo: string | null;
  externa: boolean;
  /** true quando é pessoa real da casa, não personagem */
  real: boolean;
  /** true quando pertence a esta marca; false quando é da casa toda */
  daMarca: boolean;
};

/**
 * Os rostos treinados que esta marca pode usar.
 *
 * Por que isto merece um bloco próprio, acima da lista de personagens: um
 * personagem com Soul treinado e um personagem só descrito em texto parecem a
 * mesma coisa na lista, e não são. O descrito em texto devolve um rosto
 * diferente a cada geração — numa sequência de seis cenas a protagonista troca
 * de cara no meio, que é o jeito mais rápido de um vídeo entregar que foi feito
 * por máquina. O treinado volta igual sempre.
 *
 * O aviso de retrato emprestado não é decoração: enquanto a foto aponta para a
 * origem na Higgsfield, ela pode morrer sem avisar, e foi assim que as fotos
 * das marcas se perderam antes. O botão copia para o nosso armazenamento.
 */
export function PersonagensTreinados({ rostos }: { rostos: RostoTreinado[] }) {
  const [pendente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const emprestados = rostos.filter((r) => r.externa).length;

  if (rostos.length === 0) {
    return (
      <div className="mb-5 rounded-lg border border-dashed border-line px-4 py-3">
        <p className="text-xs font-medium text-ink">Nenhum rosto treinado ainda</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
          Um personagem descrito só em texto sai com um rosto diferente a cada geração. Treine o rosto
          na Higgsfield (Soul) e ele volta igual em toda cena, que é o que faz uma sequência de story
          ter a mesma pessoa do começo ao fim.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-5 rounded-lg border border-line bg-panel2/40 px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-xs font-medium text-ink">Rostos treinados</p>
        <span className="text-[11px] text-faint">
          o mesmo rosto em toda cena, porque a identidade vem do modelo e não da descrição
        </span>
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-3">
        {rostos.map((r) => (
          <li key={r.id} className="flex w-16 flex-col items-center gap-1">
            {r.foto ? (
              <Image
                src={r.foto}
                alt={r.nome}
                width={48}
                height={48}
                unoptimized
                className="h-12 w-12 rounded-full border border-line object-cover"
              />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-full bg-panel2 text-sm font-semibold text-dim">
                {(r.nome[0] ?? "?").toUpperCase()}
              </span>
            )}
            <span className="w-full truncate text-center text-[10px] leading-tight text-dim" title={r.nome}>
              {r.nome}
            </span>
            {/* quem é da casa toda vale para todas as marcas; o rótulo evita a
                dúvida de por que um rosto aparece numa marca que não o cadastrou */}
            <span className="text-[9px] leading-none text-faint">
              {r.real ? "pessoa real" : r.daMarca ? "desta marca" : "da casa"}
            </span>
          </li>
        ))}
      </ul>

      {emprestados > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
          <p className="min-w-0 flex-1 text-[11px] leading-snug text-warn">
            {emprestados === 1
              ? "1 retrato ainda está hospedado na Higgsfield"
              : `${emprestados} retratos ainda estão hospedados na Higgsfield`}
            . Essas URLs podem sair do ar sem aviso.
          </p>
          <button
            type="button"
            disabled={pendente}
            onClick={() => {
              setAviso(null);
              startTransition(async () => {
                const r = await copiarRetratosAction();
                setAviso(
                  r.ok
                    ? r.falhas.length > 0
                      ? `${r.copiados} copiado(s). Não deu em: ${r.falhas.join("; ")}`
                      : `${r.copiados} retrato(s) agora são nossos`
                    : (r.error ?? "não deu para copiar")
                );
              });
            }}
            className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-line px-3 text-xs text-dim transition-colors hover:border-line2 hover:text-ink disabled:opacity-50"
          >
            {pendente ? "copiando…" : "Guardar os retratos aqui"}
          </button>
        </div>
      )}

      {aviso && (
        <p role="status" className="mt-2 text-[11px] text-dim">
          {aviso}
        </p>
      )}
    </div>
  );
}
