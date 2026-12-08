"use client";

import { useMemo, useState, useTransition } from "react";
import { salvarPilaresAction } from "@/app/(app)/marcas/actions";
import { conferirPilares, distribuir, MAX_PILARES, type Pilar } from "@/server/pilares";

type Props = {
  brandId: string;
  slug: string;
  iniciais: Pilar[];
  /** quantos posts o ciclo produz, para mostrar a conta de verdade */
  postsPorCiclo: number;
  /** o que de fato saiu nos últimos 30 dias, por pilar */
  real: Record<string, number>;
};

const TIPO_TEXTO: Record<Pilar["tipo"], string> = {
  fixo: "assunto sai do que já sabemos da empresa",
  dinamico: "busca sinal lá fora na hora de gerar",
};

/**
 * O esqueleto de conteúdo da marca.
 *
 * A tela mostra a distribuição resultante enquanto a pessoa mexe nos pesos,
 * porque peso sozinho é abstrato: "2" não diz nada, "2 dos 7 posts da semana"
 * diz. E mostra ao lado o que de fato saiu, que é onde o desvio aparece.
 */
export function PilaresMarca({ brandId, slug, iniciais, postsPorCiclo, real }: Props) {
  const [pilares, setPilares] = useState<Pilar[]>(iniciais);
  const [pendente, iniciar] = useTransition();
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  const problemas = useMemo(() => conferirPilares(pilares), [pilares]);
  const vagas = useMemo(() => distribuir(pilares, postsPorCiclo), [pilares, postsPorCiclo]);
  const vagaDe = useMemo(
    () => Object.fromEntries(vagas.map((v) => [v.pilar.chave, v.vagas])),
    [vagas]
  );
  const erro = problemas.find((p) => p.nivel === "erro");
  const sujo = JSON.stringify(pilares) !== JSON.stringify(iniciais);

  function mudar(chave: string, campo: keyof Pilar, valor: Pilar[keyof Pilar]) {
    setMsg(null);
    setPilares((lista) =>
      lista.map((p) => (p.chave === chave ? { ...p, [campo]: valor } : p))
    );
  }

  function salvar() {
    setMsg(null);
    iniciar(async () => {
      const r = await salvarPilaresAction(brandId, slug, pilares);
      setMsg(
        r.ok
          ? { tipo: "ok", texto: "esqueleto salvo" }
          : { tipo: "erro", texto: r.erro ?? "não deu certo" }
      );
    });
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Pilares de conteúdo</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
            Sobre o que esta marca fala, e em que proporção. O peso reparte as vagas do ciclo:
            peso 2 recebe o dobro de um peso 1. A pesquisa de mercado recomenda no máximo{" "}
            {MAX_PILARES} pilares ativos.
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-panel2 px-2 py-1 text-[11px] text-dim">
          ciclo de {postsPorCiclo} {postsPorCiclo === 1 ? "post" : "posts"}
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {pilares.map((p) => {
          const n = vagaDe[p.chave] ?? 0;
          const saiu = real[p.chave] ?? 0;
          return (
            <li
              key={p.chave}
              className={`rounded-lg border p-3 ${p.ativo ? "border-line bg-panel2/40" : "border-line/60 bg-transparent opacity-60"}`}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={p.ativo}
                    onChange={(e) => mudar(p.chave, "ativo", e.target.checked)}
                    aria-label={`${p.nome} ativo`}
                    className="h-4 w-4 accent-ink"
                  />
                  <span className="text-[13px] font-semibold text-ink">{p.nome}</span>
                </label>

                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] ${p.tipo === "dinamico" ? "bg-info/15 text-info" : "bg-panel2 text-dim"}`}
                  title={TIPO_TEXTO[p.tipo]}
                >
                  {p.tipo === "dinamico" ? "dinâmico" : "fixo"}
                </span>

                <label className="flex items-center gap-1.5 text-[11px] text-faint">
                  peso
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={p.peso}
                    onChange={(e) => mudar(p.chave, "peso", Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    aria-label={`peso de ${p.nome}`}
                    className="w-14 rounded-md border border-line bg-canvas px-2 py-1 text-[12px] text-ink"
                  />
                </label>

                <span className="ml-auto flex items-center gap-2 text-[11px]">
                  <span className={n > 0 ? "font-semibold text-ink" : "text-faint"}>
                    {n} {n === 1 ? "vaga" : "vagas"}
                  </span>
                  {/* O planejado ao lado do real: é aqui que o desvio aparece,
                      e desvio escondido não vira correção. */}
                  <span className="text-faint" title="publicados nos últimos 30 dias">
                    · saíram {saiu}
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
                {p.descricao || TIPO_TEXTO[p.tipo]}
              </p>
            </li>
          );
        })}
      </ul>

      {problemas.length > 0 && (
        <ul className="mt-3 space-y-1">
          {problemas.map((pr) => (
            <li
              key={pr.texto}
              role={pr.nivel === "erro" ? "alert" : undefined}
              className={`text-[11px] leading-relaxed ${pr.nivel === "erro" ? "text-bad" : "text-warn"}`}
            >
              {pr.nivel === "erro" ? "Impede salvar: " : "Atenção: "}
              {pr.texto}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={salvar}
          disabled={pendente || !sujo || Boolean(erro)}
          className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-ink px-3.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pendente && (
            <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-canvas/40 border-t-canvas" />
          )}
          Salvar esqueleto
        </button>
        {sujo && !pendente && !msg && (
          <span className="text-[11px] text-faint">há mudanças não salvas</span>
        )}
        {msg && (
          <span
            role={msg.tipo === "erro" ? "alert" : undefined}
            className={`text-[11px] ${msg.tipo === "ok" ? "text-ok" : "text-bad"}`}
          >
            {msg.texto}
          </span>
        )}
      </div>
    </section>
  );
}
