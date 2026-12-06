"use client";

import { useEffect, useState, useTransition } from "react";
import { Regressivo } from "@/components/relogio-ciclo";
import { moverEtapaAction } from "@/app/(app)/workflow/actions";
import { fmtDate } from "@/lib/ui";
import type { AcaoEtapa } from "@/server/workflow";
import type { EstadoPrazo, PrazoCiclo } from "@/server/ciclo";

export type CardWorkflow = {
  id: string;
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
  prazo: PrazoCiclo | null;
  esperaHumano: boolean;
  /** "08:42" — o limite desta etapa no fuso do ciclo */
  prazoHora: string;
  /** uma linha que diz do que se trata: assunto do analista ou a 1a frase */
  resumo: string;
  /** true quando o resumo veio do assunto escrito pelo analista */
  temAssunto: boolean;
  /** a legenda inteira, para o detalhe */
  legenda: string;
  imagemPrompt: string | null;
  analista: string | null;
  /** o gestor por IA decide sozinho quando o tempo do card acabar? */
  autoAprovar: boolean;
  /** a defesa: por que este assunto, para esta marca, agora */
  justificativa: string | null;
  /** de onde veio o sinal que originou a pauta */
  fonte: { label: string | null; url: string | null } | null;
  aprovacao: { por: string; quando: string; tipo: string | null } | null;
};

/** "2h 05" / "18 min" / "3 d" — compacto, porque cabe num card estreito */
function humano(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  if (d >= 1) return `${d} d ${Math.floor((s % 86400) / 3600)}h`;
  const h = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  if (h >= 1) return `${h}h ${String(min).padStart(2, "0")}`;
  if (min >= 1) return `${min} min`;
  return `${s}s`;
}

/**
 * Contagem regressiva do prazo da etapa.
 *
 * O servidor manda só o instante limite; quem conta é o navegador, senão o
 * número nasce velho e a hidratação diverge. Por isso o primeiro render (que
 * tem de casar com o HTML do servidor) mostra a hora limite, e a contagem viva
 * entra depois que o componente monta.
 */
function Prazo({ prazo, esperaHumano, hora }: { prazo: PrazoCiclo; esperaHumano: boolean; hora: string }) {
  const [restante, setRestante] = useState<number | null>(null);

  useEffect(() => {
    const limite = new Date(prazo.limiteISO).getTime();
    const tick = () => setRestante(limite - Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [prazo.limiteISO]);

  // o estado vem do servidor, mas o relógio do cliente manda assim que monta:
  // um card aberto há meia hora não pode seguir dizendo "no prazo"
  const estado: EstadoPrazo =
    restante === null
      ? prazo.estado
      : restante <= 0
        ? "estourado"
        : restante <= prazo.fatiaMin * 60_000 * 0.25
          ? "atencao"
          : "no_prazo";

  const cor =
    estado === "estourado"
      ? "border-bad/40 bg-bad/10 text-bad"
      : estado === "atencao"
        ? "border-warn/40 bg-warn/10 text-warn"
        : "border-line bg-panel2 text-dim";

  const texto =
    restante === null
      ? `até ${hora}`
      : restante <= 0
        ? `${humano(-restante)} além de ${hora}`
        : `${humano(restante)} até ${hora}`;

  return (
    <span
      title={`Esta etapa tem ${Math.round(prazo.fatiaMin)} min no ciclo de hoje e fecha às ${hora}.`}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${cor}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {esperaHumano && estado !== "no_prazo" ? `aprovação: ${texto}` : texto}
    </span>
  );
}

/**
 * Para onde o botão leva, e em que departamento isso fica.
 *
 * "Enviar para redação" sozinho confundia: a Redação não está na aba Pauta,
 * está em Criação, e o card sumia da tela sem explicação. Agora o rótulo diz
 * o destino e o departamento, e o verbo deixa claro que é avanço de trabalho,
 * não decisão de aprovação (essa tem botão próprio, Aprovar / Devolver).
 */
/** para onde o card volta ao ser reprovado, por etapa */
const DESTINO_DEVOLVER: Record<string, string> = {
  adaptacao: "Entrada",
  redacao: "Adaptação",
  revisao_copy: "Redação",
  aprovacao_copy: "Redação",
  design: "Redação",
  revisao_arte: "Design",
  aprovacao_arte: "Design",
};

const DESTINO_AVANCAR: Record<string, { etapa: string; dep: string }> = {
  entrada: { etapa: "Adaptação", dep: "Pauta" },
  adaptacao: { etapa: "Redação", dep: "Criação" },
  redacao: { etapa: "Revisão de marca", dep: "Supervisão" },
  revisao_copy: { etapa: "Aprovação", dep: "Supervisão" },
  design: { etapa: "Revisão da arte", dep: "Supervisão" },
  revisao_arte: { etapa: "Aprovação", dep: "Supervisão" },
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
  const [aberto, setAberto] = useState(false);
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
      {/* O resumo nunca fica vazio: assunto do analista quando existe, senão a
          primeira frase da legenda. O card antes abria com uma foto e nada
          escrito, e não dava para decidir sem adivinhar o conteúdo. */}
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
        {card.temAssunto ? "Pauta" : "Resumo"}
      </p>
      <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{card.resumo}</p>

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-faint transition-colors hover:text-dim"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          aria-hidden
          className={`h-3 w-3 transition-transform ${aberto ? "rotate-90" : ""}`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
        {aberto ? "esconder detalhes" : "ver detalhes"}
      </button>

      {aberto && (
        <div className="mt-2 space-y-2 rounded-md border border-line bg-panel2/60 p-2.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Legenda</p>
            <p className="mt-0.5 whitespace-pre-wrap text-[11px] leading-relaxed text-dim">
              {card.legenda || "(ainda sem legenda escrita)"}
            </p>
          </div>
          {card.imagemPrompt && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Como a arte foi pedida</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-faint">{card.imagemPrompt}</p>
            </div>
          )}
          {card.analista && (
            <p className="text-[11px] text-faint">
              Escrito por <span className="text-dim">{card.analista}</span>
            </p>
          )}
        </div>
      )}

      {/* O selo fica no alto: quem olha o quadro quer saber antes de tudo se
          aquilo já passou por alguém, e se foi gente ou o piloto automático. */}
      {card.aprovacao && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-ok/40 bg-ok/10 px-2 py-1 text-[11px] font-medium text-ok">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4 4 10-10" />
          </svg>
          {card.aprovacao.tipo === "gestor" ? "Aprovado pelo gestor automático" : `Aprovado por ${card.aprovacao.por}`}
          <span className="font-normal text-ok/70">· {fmtDate(card.aprovacao.quando)}</span>
        </p>
      )}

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
        {card.prazo && <Prazo prazo={card.prazo} esperaHumano={card.esperaHumano} hora={card.prazoHora} />}
      </div>

      {/* Quem decide, se ninguém decidir. Nas duas etapas de aprovação o card
          tem dois relógios diferentes e misturá-los confunde: o prazo da etapa
          é a meta do ciclo; este aqui é a hora em que o gestor por IA assume a
          decisão. Quando a automação está desligada, dizer isso vale mais que
          esconder: significa que o card fica parado até alguém clicar. */}
      {/* O relógio do card. Cada etapa dá X minutos contados da CHEGADA deste
          post nela; vencido o tempo, o gestor por IA decide no lugar de quem
          não decidiu. Com a chave desligada o card só fica marcado como
          atrasado, e é isso que o texto diz: esconder faria parecer que algo
          vai acontecer sozinho quando nada vai. */}
      {card.prazo && (
        <p
          className={`mt-2 inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
            card.autoAprovar ? "border-info/40 bg-info/10 text-info" : "border-line bg-panel2 text-faint"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3 shrink-0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {card.autoAprovar ? (
            <>
              Gestor por IA assume em{" "}
              <Regressivo
                alvoISO={card.prazo.limiteISO}
                rotuloFixo={`${Math.round(card.prazo.fatiaMin)} min`}
                sufixoAtraso="além do tempo, decide na próxima varredura"
                className="font-semibold tabular-nums"
              />
            </>
          ) : (
            <>Gestor por IA desligado: o card espera uma pessoa decidir</>
          )}
        </p>
      )}

      {/* A defesa é o que o gerente lê para aprovar ou devolver. Sem ela o card
          era uma foto e um prazo, e a decisão virava chute. */}
      {card.justificativa && (
        <div className="mt-2.5 rounded-md border-l-2 border-line2 bg-panel2/60 py-1.5 pl-2.5 pr-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Por que esta pauta</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-dim">{card.justificativa}</p>
          {card.fonte?.label && (
            <p className="mt-1 truncate text-[10px] text-faint">
              Origem:{" "}
              {card.fonte.url ? (
                <a href={card.fonte.url} target="_blank" rel="noreferrer" className="underline hover:text-dim">
                  {card.fonte.label}
                </a>
              ) : (
                card.fonte.label
              )}
            </p>
          )}
        </div>
      )}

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
              title={
                DESTINO_AVANCAR[card.etapa]
                  ? `Marca esta etapa como feita e manda o card para ${DESTINO_AVANCAR[card.etapa].etapa}, no departamento ${DESTINO_AVANCAR[card.etapa].dep}.`
                  : "Avança o card para a próxima etapa"
              }
              className={`${btn} w-full gap-1.5 border border-line text-dim hover:border-line2 hover:text-ink`}
            >
              <span>Aprovar</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span className="truncate">
                {DESTINO_AVANCAR[card.etapa]?.etapa ?? "próxima etapa"}
                {DESTINO_AVANCAR[card.etapa] && (
                  <span className="text-faint"> ({DESTINO_AVANCAR[card.etapa].dep})</span>
                )}
              </span>
            </button>
          )}

          {/* Reprovar fica ao lado de Aprovar em QUALQUER etapa que tenha uma
              anterior: quem recebe trabalho torto precisa poder mandar de
              volta com a orientação, não só o supervisor. */}
          {temAvancar && temDevolver && !devolvendo && (
            <button
              type="button"
              disabled={pendente}
              onClick={() => setDevolvendo(true)}
              className={`${btn} w-full border border-line text-faint hover:border-bad/50 hover:text-bad`}
            >
              Reprovar e devolver
            </button>
          )}

          {(temAprovar || (temDevolver && !temAvancar)) && !devolvendo && (
            <div className="grid grid-cols-2 gap-2">
              {temAprovar ? (
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => executar("aprovar")}
                  title={`Aprova e segue para ${card.etapa === "aprovacao_copy" ? "Design" : "Pronta"}. Fica registrado no card quem aprovou.`}
                  className={`${btn} bg-ink text-canvas`}
                >
                  Aprovar
                </button>
              ) : (
                <span />
              )}
              {temDevolver && (
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => setDevolvendo(true)}
                  title={`Volta o card para ${card.etapa.startsWith("aprovacao_copy") || card.etapa === "revisao_copy" ? "Redação" : "Design"}, com o motivo, para quem fez corrigir.`}
                  className={`${btn} border border-line text-dim hover:text-ink`}
                >
                  Reprovar
                </button>
              )}
            </div>
          )}

          {temDevolver && devolvendo && (
            <div className="space-y-2 rounded-md border border-bad/30 bg-bad/5 p-2">
              <p className="text-[11px] text-dim">
                Escreva o que precisa mudar. O texto volta junto com o card para{" "}
                <span className="font-medium text-ink">{DESTINO_DEVOLVER[card.etapa] ?? "a etapa anterior"}</span> e é
                o que quem for refazer vai ler.
              </p>
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                rows={3}
                placeholder="Ex.: trocar o gancho, está genérico. Falar do prazo de implantação em vez de 'tecnologia de ponta'."
                aria-label="Orientações para quem vai refazer"
                className="w-full rounded-md border border-line bg-panel px-2 py-1.5 text-xs text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
              />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={pendente} onClick={() => setDevolvendo(false)} className={`${btn} border border-line text-dim`}>
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={pendente || motivo.trim().length < 5}
                  title={motivo.trim().length < 5 ? "Escreva a orientação antes de devolver" : undefined}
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
