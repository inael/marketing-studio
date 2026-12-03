"use client";

import { useState, useTransition } from "react";
import { moverEtapaAction } from "@/app/(app)/workflow/actions";
import { fmtDate } from "@/lib/ui";
import type { AcaoEtapa } from "@/server/workflow";

export type CardWorkflow = {
  id: string;
  titulo: string;
  marca: { nome: string; cor: string } | null;
  arte: string | null;
  data: string;
  etapa: string;
  trilha: string;
  quem: string;
  motivo: string | null;
  erro: string | null;
  falhou: boolean;
  acoes: AcaoEtapa[];
};

const ROTULO_AVANCAR: Record<string, string> = {
  entrada: "Enviar para adaptação",
  adaptacao: "Enviar para redação",
  redacao: "Enviar para revisão de marca",
  revisao_copy: "Revisão ok: enviar para aprovação",
  design: "Enviar para revisão da arte",
  revisao_arte: "Revisão ok: enviar para aprovação",
};

const ESTADO_CURTO: Record<string, string> = {
  revisao_copy: "Copy em revisão de marca",
  aprovacao_copy: "Copy aguardando supervisor",
  revisao_arte: "Arte em revisão de marca",
  aprovacao_arte: "Arte aguardando supervisor",
};

const btn =
  "inline-flex min-h-9 items-center justify-center rounded-md px-3 text-xs font-medium transition-colors disabled:opacity-50";

export function WorkflowCard({ card }: { card: CardWorkflow }) {
  const [pendente, startTransition] = useTransition();
  const [devolvendo, setDevolvendo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  function executar(acao: AcaoEtapa, texto?: string) {
    setErro(null);
    startTransition(async () => {
      const r = await moverEtapaAction(card.id, acao, texto);
      if (!r.ok) setErro(r.error);
      else {
        setDevolvendo(false);
        setMotivo("");
      }
    });
  }

  const temAvancar = card.acoes.includes("avancar");
  const temAprovar = card.acoes.includes("aprovar");
  const temDevolver = card.acoes.includes("devolver");
  const temAcao = temAvancar || temAprovar || temDevolver;

  return (
    <li className="rounded-lg border border-line bg-canvas p-3">
      <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{card.titulo}</p>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-dim">
        {card.marca && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-panel2 px-2 py-1">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: card.marca.cor }} />
            {card.marca.nome}
          </span>
        )}
        <span className="rounded-md border border-line px-2 py-1 text-[11px] text-dim">
          {card.trilha === "pago" ? "Pago" : "Orgânico"}
        </span>
        {ESTADO_CURTO[card.etapa] && (
          <span className="rounded-md bg-warn/15 px-2 py-1 text-[11px] text-warn">{ESTADO_CURTO[card.etapa]}</span>
        )}
      </div>

      {card.arte && (
        <div className="mt-3 overflow-hidden rounded-md border border-line bg-panel2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.arte} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
        </div>
      )}

      {card.motivo && (
        <p className="mt-2 rounded-md border border-bad/40 bg-bad/10 px-2 py-1.5 text-[11px] text-bad">
          Devolvido: {card.motivo}
        </p>
      )}

      <p className="mt-2 text-[11px] text-faint">Com: {card.quem}</p>

      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-faint">
        <span>{fmtDate(card.data)}</span>
        {card.falhou && card.erro && <span className="line-clamp-1 text-bad">{card.erro}</span>}
      </div>

      {temAcao && (
        <div className="mt-3 space-y-2">
          {temAvancar && (
            <button
              type="button"
              disabled={pendente}
              onClick={() => executar("avancar")}
              className={`${btn} w-full border border-line text-dim hover:border-line2 hover:text-ink`}
            >
              {ROTULO_AVANCAR[card.etapa] ?? "Avançar"}
            </button>
          )}

          {(temAprovar || temDevolver) && !devolvendo && (
            <div className="grid grid-cols-2 gap-2">
              {temAprovar ? (
                <button type="button" disabled={pendente} onClick={() => executar("aprovar")} className={`${btn} bg-ink text-canvas`}>
                  Aprovar
                </button>
              ) : (
                <span />
              )}
              {temDevolver && (
                <button type="button" disabled={pendente} onClick={() => setDevolvendo(true)} className={`${btn} border border-line text-dim hover:text-ink`}>
                  Devolver
                </button>
              )}
            </div>
          )}

          {temDevolver && devolvendo && (
            <div className="space-y-2">
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                rows={2}
                placeholder="Motivo da devolução (obrigatório)"
                aria-label="Motivo da devolução"
                className="w-full rounded-md border border-line bg-panel px-2 py-1.5 text-xs text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
              />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={pendente} onClick={() => setDevolvendo(false)} className={`${btn} border border-line text-dim`}>
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={pendente || !motivo.trim()}
                  onClick={() => executar("devolver", motivo)}
                  className={`${btn} bg-bad text-canvas`}
                >
                  Devolver
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {erro && <p role="alert" className="mt-2 text-[11px] text-bad">{erro}</p>}
    </li>
  );
}
