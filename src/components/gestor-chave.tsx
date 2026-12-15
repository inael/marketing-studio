"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { definirModoGestor } from "@/app/(app)/workflow/actions";
import { MODOS_GESTOR, ROTULO_MODO, type ModoGestor } from "@/server/gestor-modo";

export type RetratoDoGestor = {
  nome: string;
  titulo: string;
  /** o rosto trabalhando: a foto de verdade, ou o bonequinho sorrindo */
  trabalhando: string;
  /** o rosto parado: a mesma foto em cinza, ou o bonequinho emburrado */
  parado: string;
  /** false quando a foto é gerada do nome, e não um retrato de verdade */
  temFoto: boolean;
  /** para abrir a ficha dele e trocar foto, traços e modelo */
  id: string | null;
};

/**
 * O posto do gestor, com a cara de quem assume o posto.
 *
 * Por que um retrato e não só um controle: a pergunta que o quadro precisa
 * responder de longe é "tem alguém cuidando disto?". Três botões cinzas não
 * respondem; um rosto apagado responde antes de qualquer leitura.
 *
 * E por que o nome: o gestor é uma pessoa do time, cadastrada com traços e
 * modelo próprios. "Marina recomenda devolver" é uma frase que se julga; "o
 * sistema recomenda" é uma frase que se obedece ou se ignora. A diferença
 * entre as duas é o que decide se alguém vai ler o parecer.
 *
 * Três postos e não dois: entre decidir tudo sozinho e não fazer nada existe
 * analisar e recomendar, que é a posição em que se descobre se dá para
 * confiar nele no automático.
 *
 * O posto muda na tela antes da resposta do servidor. Controle que demora a
 * reagir é controle que a pessoa clica duas vezes; se der erro, o rosto volta
 * ao que era e o motivo aparece escrito.
 */
export function GestorChave({
  modo,
  retrato,
  aguardando,
  pareceres,
  excecoes = 0,
}: {
  modo: ModoGestor;
  /** null quando não há nenhuma persona com papel de gestor ativa */
  retrato: RetratoDoGestor | null;
  /** quantos cards estão parados além do prazo */
  aguardando: number;
  /** quantos pareceres estão em aberto, esperando alguém julgar */
  pareceres: number;
  /**
   * Quantas decisões estão configuradas fora deste posto geral.
   *
   * Sem este número o controle mente: alguém põe o geral no automático aqui,
   * vê o botão acender e entende que o gestor passou a decidir tudo, sem saber
   * que a publicação continua desligada lá na Config.
   */
  excecoes?: number;
}) {
  const [atual, setAtual] = useState<ModoGestor>(modo);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  const trabalhando = atual !== "off";

  function trocar(alvo: ModoGestor) {
    if (alvo === atual) return;
    const antes = atual;
    setAtual(alvo);
    setErro(null);
    startTransition(async () => {
      const r = await definirModoGestor(alvo);
      if (!r.ok) {
        setAtual(antes);
        setErro(r.error ?? "não deu para mudar o posto do gestor");
      }
    });
  }

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
        atual === "auto"
          ? "border-ok/40 bg-ok/5"
          : atual === "consultor"
            ? "border-info/40 bg-info/5"
            : "border-line bg-panel"
      }`}
    >
      {retrato ? (
        <Image
          src={trabalhando ? retrato.trabalhando : retrato.parado}
          alt=""
          aria-hidden
          width={40}
          height={40}
          unoptimized
          className={`h-10 w-10 shrink-0 rounded-lg bg-panel2 object-cover transition-all duration-300 ${
            trabalhando ? "grayscale-0 opacity-100" : "grayscale opacity-60"
          }`}
        />
      ) : (
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-dashed border-line2 text-[10px] text-faint"
        >
          ?
        </span>
      )}

      <div className="min-w-0">
        {retrato ? (
          <p className="truncate text-xs font-semibold text-ink">
            {retrato.id ? (
              <Link href={`/time/${retrato.id}`} className="hover:underline" title="Abrir a ficha do gestor">
                {retrato.nome}
              </Link>
            ) : (
              retrato.nome
            )}
            <span className="ml-1 font-normal text-faint">{retrato.titulo}</span>
          </p>
        ) : (
          <p className="text-xs font-semibold text-warn">
            <Link href="/time" className="hover:underline">
              nenhum gestor no time
            </Link>
          </p>
        )}
        <p className="text-[11px] leading-snug text-faint">
          {!retrato ? (
            <>cadastre alguém com papel de gestor para ligar isto</>
          ) : atual === "consultor" && pareceres > 0 ? (
            <span className="text-info">
              {pareceres} {pareceres === 1 ? "parecer esperando você" : "pareceres esperando você"}
            </span>
          ) : atual === "off" && aguardando > 0 ? (
            <>
              <span className="text-warn">
                {aguardando} {aguardando === 1 ? "card parado" : "cards parados"}
              </span>{" "}
              · {ROTULO_MODO.off.frase}
            </>
          ) : (
            ROTULO_MODO[atual].frase
          )}
        </p>
        {excecoes > 0 && (
          <p className="text-[11px] leading-snug text-warn">
            <Link href="/config" className="hover:underline" title="Ver decisão por decisão">
              {excecoes === 1
                ? "1 decisão está fora deste posto"
                : `${excecoes} decisões estão fora deste posto`}
            </Link>
          </p>
        )}
      </div>

      {/* Três postos lado a lado em vez de um interruptor: a posição do meio não
          é "meio ligado", é um trabalho diferente, e um switch de dois estados
          não tem como dizer isso. */}
      <div
        role="radiogroup"
        aria-label="Posto do gestor por IA"
        className="ml-1 flex shrink-0 overflow-hidden rounded-lg border border-line"
      >
        {MODOS_GESTOR.map((m) => {
          const ativo = atual === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={ativo}
              disabled={pendente || (!retrato && m !== "off")}
              onClick={() => trocar(m)}
              title={ROTULO_MODO[m].frase}
              className={`border-r border-line px-2.5 py-1.5 text-[11px] font-medium transition-colors last:border-r-0 disabled:opacity-40 ${
                ativo
                  ? m === "auto"
                    ? "bg-ok/80 text-canvas"
                    : m === "consultor"
                      ? "bg-info/80 text-canvas"
                      : "bg-panel2 text-ink"
                  : "bg-panel text-dim hover:bg-panel2 hover:text-ink"
              }`}
            >
              {ROTULO_MODO[m].curto}
            </button>
          );
        })}
      </div>

      {erro && (
        <p role="alert" className="text-[11px] text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}
