"use client";

import { useState, useTransition } from "react";
import { ReferenciaUpload } from "@/components/referencia-upload";

export type RefVisual = {
  id: string;
  url: string;
  nota: string | null;
  fonteUrl: string | null;
};

export type BlocoPilar = {
  chave: string;
  nome: string;
  descricao: string;
  /** o que esperar visualmente deste tipo, para quem nunca montou o padrão */
  exemplo: string;
  refs: RefVisual[];
};

/**
 * O padrão visual de cada tipo de post.
 *
 * As referências de estilo eram uma pasta só por marca, e isso produzia um
 * estilo médio: o gerador recebia notícia, bastidor e prova no mesmo saco e
 * devolvia peças que não eram nenhum dos três direito. Uma notícia precisa de
 * manchete legível e cara de jornal; um bastidor precisa parecer foto de
 * celular. São padrões diferentes, então são pastas diferentes.
 *
 * A NOTA é o que de fato chega ao gerador, e a tela insiste nisso de propósito.
 * O modelo de imagem desta casa recebe texto: uma referência sem nota só serve
 * para a pessoa comparar o resultado depois, e achar que ela está guiando a
 * geração seria pior que não tê-la. Por isso cada imagem sem nota aparece
 * marcada, e o rodapé diz quantas ficaram mudas.
 */
export function PadraoPorPilar({
  blocos,
  brandId,
  maximo,
  aoEnviar,
  aoRemover,
  aoAnotar,
}: {
  blocos: BlocoPilar[];
  brandId: string;
  maximo: number;
  aoEnviar: (pilar: string, url: string) => Promise<void>;
  aoRemover: (id: string) => Promise<void>;
  aoAnotar: (id: string, nota: string, fonteUrl: string) => Promise<void>;
}) {
  return (
    <div className="space-y-8">
      {blocos.map((b) => (
        <Bloco
          key={b.chave}
          bloco={b}
          brandId={brandId}
          maximo={maximo}
          aoEnviar={aoEnviar}
          aoRemover={aoRemover}
          aoAnotar={aoAnotar}
        />
      ))}
    </div>
  );
}

function Bloco({
  bloco,
  brandId,
  maximo,
  aoEnviar,
  aoRemover,
  aoAnotar,
}: {
  bloco: BlocoPilar;
  brandId: string;
  maximo: number;
  aoEnviar: (pilar: string, url: string) => Promise<void>;
  aoRemover: (id: string) => Promise<void>;
  aoAnotar: (id: string, nota: string, fonteUrl: string) => Promise<void>;
}) {
  const mudas = bloco.refs.filter((r) => !r.nota?.trim()).length;

  return (
    <section className="rounded-xl border border-line bg-panel p-4" aria-labelledby={`pilar-${bloco.chave}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`pilar-${bloco.chave}`} className="text-sm font-semibold text-ink">
          {bloco.nome}
        </h3>
        <span className="text-xs text-faint">
          {bloco.refs.length} de {maximo}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-dim">{bloco.descricao}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-faint">
        O que costuma importar aqui: {bloco.exemplo}
      </p>

      {bloco.refs.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed border-line px-3 py-2.5 text-[11px] leading-relaxed text-faint">
          Sem referência própria. Enquanto estiver assim, este tipo usa o padrão geral da marca, o
          que é melhor que nada mas entrega um estilo médio de todos os tipos.
        </p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bloco.refs.map((r) => (
            <Cartao key={r.id} ref_={r} aoRemover={aoRemover} aoAnotar={aoAnotar} />
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {bloco.refs.length < maximo && (
          <ReferenciaUpload
            rotulo={bloco.refs.length === 0 ? `Enviar referência de ${bloco.nome}` : "Enviar mais"}
            multiplo
            brandId={brandId}
            aoEnviar={(url) => aoEnviar(bloco.chave, url)}
          />
        )}
        {mudas > 0 && (
          <p className="text-[11px] text-warn">
            {mudas === 1
              ? "1 referência sem nota: ela não chega ao gerador"
              : `${mudas} referências sem nota: elas não chegam ao gerador`}
          </p>
        )}
      </div>
    </section>
  );
}

function Cartao({
  ref_,
  aoRemover,
  aoAnotar,
}: {
  ref_: RefVisual;
  aoRemover: (id: string) => Promise<void>;
  aoAnotar: (id: string, nota: string, fonteUrl: string) => Promise<void>;
}) {
  const [nota, setNota] = useState(ref_.nota ?? "");
  const [fonte, setFonte] = useState(ref_.fonteUrl ?? "");
  const [salvo, setSalvo] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();
  const sujo = nota !== (ref_.nota ?? "") || fonte !== (ref_.fonteUrl ?? "");

  return (
    <li className="overflow-hidden rounded-lg border border-line bg-canvas">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ref_.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        <button
          type="button"
          disabled={pendente}
          onClick={() => startTransition(async () => void (await aoRemover(ref_.id)))}
          className="absolute right-1.5 top-1.5 rounded-md bg-canvas/85 px-2 py-1 text-[11px] text-dim transition-colors hover:text-bad disabled:opacity-50"
        >
          Remover
        </button>
        {!ref_.nota?.trim() && (
          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-warn/90 px-1.5 py-0.5 text-[10px] font-medium text-canvas">
            sem nota
          </span>
        )}
      </div>

      <div className="space-y-2 p-2.5">
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
            O que manter desta
          </span>
          <textarea
            value={nota}
            onChange={(e) => {
              setNota(e.target.value);
              setSalvo(null);
            }}
            rows={2}
            placeholder="Ex.: manchete em caixa alta no topo, foto ocupando 60% e tarja da cor da marca embaixo."
            className="mt-1 w-full rounded-md border border-line bg-panel px-2 py-1.5 text-[11px] text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
          />
        </label>

        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
            Post de origem
          </span>
          <input
            value={fonte}
            onChange={(e) => {
              setFonte(e.target.value);
              setSalvo(null);
            }}
            placeholder="https://instagram.com/p/..."
            className="mt-1 w-full rounded-md border border-line bg-panel px-2 py-1.5 text-[11px] text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
          />
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pendente || !sujo}
            onClick={() =>
              startTransition(async () => {
                await aoAnotar(ref_.id, nota, fonte);
                setSalvo("salvo");
              })
            }
            className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-[11px] text-dim transition-colors hover:border-line2 hover:text-ink disabled:opacity-40"
          >
            {pendente ? "salvando…" : "Salvar"}
          </button>
          {salvo && <span className="text-[11px] text-ok">{salvo}</span>}
          {ref_.fonteUrl && (
            <a
              href={ref_.fonteUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-[11px] text-info hover:underline"
            >
              ver o post
            </a>
          )}
        </div>
      </div>
    </li>
  );
}
