"use client";

import { useEffect, useState, useTransition } from "react";
import { encerrarCicloAvulso, iniciarCicloAgora } from "@/app/(app)/workflow/actions";

/** "4 min 20" / "12 min" / "1h 05" — curto, porque fica num cabeçalho */
function curto(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = s % 60;
  if (h >= 1) return `${h}h ${String(m).padStart(2, "0")}`;
  if (m >= 1) return `${m} min ${String(seg).padStart(2, "0")}`;
  return `${seg}s`;
}

/**
 * Contagem regressiva até um instante.
 *
 * O servidor manda só o alvo em ISO; quem conta é o navegador. Calcular o
 * "faltam X" no servidor entrega um número que já nasce velho e ainda faz a
 * hidratação divergir, porque os dois relógios nunca batem no mesmo segundo.
 * Por isso o primeiro render mostra o rótulo fixo e a contagem entra ao montar.
 */
export function Regressivo({
  alvoISO,
  rotuloFixo,
  prefixo = "",
  sufixoAtraso = "de atraso",
  className = "",
  tick = 1000,
}: {
  alvoISO: string;
  /** o que aparece antes de montar, para o HTML do servidor bater com o do cliente */
  rotuloFixo: string;
  prefixo?: string;
  sufixoAtraso?: string;
  className?: string;
  tick?: number;
}) {
  const [restante, setRestante] = useState<number | null>(null);

  useEffect(() => {
    const alvo = new Date(alvoISO).getTime();
    const bater = () => setRestante(alvo - Date.now());
    bater();
    const id = setInterval(bater, tick);
    return () => clearInterval(id);
  }, [alvoISO, tick]);

  if (restante === null) return <span className={className}>{rotuloFixo}</span>;
  return (
    <span className={className}>
      {restante <= 0 ? `${curto(-restante)} ${sufixoAtraso}` : `${prefixo}${curto(restante)}`}
    </span>
  );
}

/**
 * Barra do ciclo: que janela está valendo, quanto falta para fechar e o botão
 * de abrir um ciclo avulso fora dos horários agendados.
 */
export function RelogioCiclo({
  inicioISO,
  fimISO,
  horaInicio,
  horaFim,
  estado,
  origem,
  proximaHora,
  postsAlvo,
  temAvulso,
  atrasados,
  aguardandoGerente,
}: {
  inicioISO: string;
  fimISO: string;
  horaInicio: string;
  horaFim: string;
  estado: "ativo" | "antes" | "encerrado";
  origem: "agendado" | "manual";
  proximaHora: string | null;
  postsAlvo: number;
  temAvulso: boolean;
  atrasados: number;
  aguardandoGerente: number;
}) {
  const [agora, setAgora] = useState<number | null>(null);
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const bater = () => setAgora(Date.now());
    bater();
    const id = setInterval(bater, 1000);
    return () => clearInterval(id);
  }, []);

  const ini = new Date(inicioISO).getTime();
  const fim = new Date(fimISO).getTime();
  const total = Math.max(1, fim - ini);
  const decorrido = agora === null ? 0 : Math.min(total, Math.max(0, agora - ini));
  const pct = Math.round((decorrido / total) * 100);

  const rodando = estado === "ativo";
  const faixa = !rodando
    ? "border-line bg-panel"
    : atrasados > 0
      ? "border-bad/40 bg-bad/10"
      : "border-line bg-panel";

  function abrir() {
    setErro(null);
    startTransition(async () => {
      const r = await iniciarCicloAgora();
      if (!r.ok) setErro(r.error);
    });
  }

  function encerrar() {
    setErro(null);
    startTransition(async () => {
      const r = await encerrarCicloAvulso();
      if (!r.ok) setErro(r.error ?? "não deu");
    });
  }

  const btn =
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-50";

  return (
    <div className={`rounded-xl border px-4 py-3 ${faixa}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-ink">
            {origem === "manual" ? "Ciclo avulso" : "Ciclo"} · {horaInicio} às {horaFim}
          </span>

          {agora === null ? (
            <span className="text-xs text-faint">carregando o relógio…</span>
          ) : estado === "antes" ? (
            <Regressivo alvoISO={inicioISO} rotuloFixo={`abre às ${horaInicio}`} prefixo="abre em " className="text-xs text-dim" />
          ) : estado === "encerrado" ? (
            <span className="text-xs text-faint">
              encerrado{proximaHora ? ` · próximo às ${proximaHora}` : " · nada mais hoje"}
            </span>
          ) : (
            <Regressivo
              alvoISO={fimISO}
              rotuloFixo={`fecha às ${horaFim}`}
              prefixo="fecha em "
              sufixoAtraso="além do fechamento"
              className="text-xs font-semibold tabular-nums text-ink"
            />
          )}

          <span className="text-xs text-faint">
            · meta de {postsAlvo} {postsAlvo === 1 ? "post" : "posts"} por marca
          </span>
          {origem === "agendado" && proximaHora && estado === "ativo" && (
            <span className="text-xs text-faint">· próximo às {proximaHora}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {aguardandoGerente > 0 && (
            <span className="rounded-md border border-warn/40 bg-warn/10 px-2 py-1 font-medium text-warn">
              {aguardandoGerente} {aguardandoGerente === 1 ? "espera" : "esperam"} aprovação
            </span>
          )}
          {atrasados > 0 && (
            <span className="rounded-md border border-bad/40 bg-bad/10 px-2 py-1 font-medium text-bad">
              {atrasados} fora do prazo
            </span>
          )}
          {temAvulso ? (
            <button type="button" onClick={encerrar} disabled={pendente} className={`${btn} border border-line text-dim hover:border-line2 hover:text-ink`}>
              Encerrar ciclo avulso
            </button>
          ) : (
            <button type="button" onClick={abrir} disabled={pendente} className={`${btn} bg-ink text-canvas hover:opacity-90`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 3.5 19 12 5 20.5V3.5z" />
              </svg>
              {pendente ? "Abrindo…" : "Iniciar ciclo agora"}
            </button>
          )}
        </div>
      </div>

      {erro && <p role="alert" className="mt-2 text-[11px] text-bad">{erro}</p>}

      {/* a barra so existe enquanto o ciclo roda: parada, parecia uma barra de rolagem */}
      {rodando && (
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Andamento do ciclo"
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-panel2"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
            !rodando ? "bg-line2" : atrasados > 0 ? "bg-bad" : "bg-ink"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      )}
    </div>
  );
}
