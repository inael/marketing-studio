"use client";

import { useState, useTransition } from "react";
import { estudarSiteAction, salvarDescricaoAction } from "@/app/(app)/marcas/actions";
import { fmtDate } from "@/lib/ui";
import type { Dossie } from "@/server/dossie";

type Props = {
  brandId: string;
  slug: string;
  site: string;
  descricao: string | null;
  dossie: Dossie | null;
  quando: string | null;
  cargo: string;
};

function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  if (!itens || itens.length === 0) return null;
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">{titulo}</p>
      <ul className="mt-1 flex flex-wrap gap-1">
        {itens.map((t) => (
          <li key={t} className="rounded-md bg-panel2 px-2 py-0.5 text-[11px] text-dim">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Estudar o site": lê o site da marca e vira contexto dos agentes.
 *
 * A descrição fica editável porque o estudo é um rascunho bom, não a verdade
 * final. Quem conhece a empresa corrige em dez segundos, e a correção é o que
 * os agentes passam a usar.
 */
export function EstudoDoSite({ brandId, slug, site, descricao, dossie, quando, cargo }: Props) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState(descricao ?? "");
  const [salvo, setSalvo] = useState(false);

  const temSite = site.trim().length > 0;

  function estudar() {
    setErro(null);
    setSalvo(false);
    iniciar(async () => {
      const r = await estudarSiteAction(brandId, slug);
      if (!r.ok) setErro(r.erro ?? "não deu certo");
    });
  }

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await salvarDescricaoAction(brandId, slug, texto);
      if (r.ok) setSalvo(true);
      else setErro(r.erro ?? "não deu certo");
    });
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">O que a empresa é</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
            Vira contexto de todo agente: quem escreve a legenda e quem pede a imagem passa a
            saber o que a marca vende e para quem.
          </p>
        </div>
        <button
          type="button"
          onClick={estudar}
          disabled={pendente || !temSite}
          title={temSite ? undefined : "cadastre o site da marca primeiro"}
          className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg bg-ink px-3.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pendente && (
            <span
              aria-hidden
              className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-canvas/40 border-t-canvas"
            />
          )}
          {pendente ? "lendo o site" : descricao ? "Estudar de novo" : "Estudar o site"}
        </button>
      </div>

      {/* A matéria-prima do estudo, ao lado do botão que a usa.
          O endereço ficava num campo lá embaixo, longe daqui: quem clicava em
          "Estudar de novo" não via de qual site o estudo ia sair, e sem isso
          não dá para saber se o resultado veio da página certa. Mostrado aqui,
          mas editável só no formulário de identidade: dois campos gravando a
          mesma coluna acabariam um sobrescrevendo o outro sem avisar. */}
      {temSite ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">
          <span>lê de</span>
          <a href={site} target="_blank" rel="noreferrer" className="text-dim underline hover:text-ink">
            {site.replace(/^https?:\/\//, "")}
          </a>
          <a href="#site_url" className="text-info hover:underline">
            alterar
          </a>
        </p>
      ) : (
        <p className="mt-2 text-[11px] text-warn">
          Falta o endereço do site:{" "}
          <a href="#site_url" className="underline hover:text-ink">
            preencher agora
          </a>
          . Sem ele não há o que ler.
        </p>
      )}

      {erro && (
        <p role="alert" className="mt-2 rounded-md border border-bad/40 bg-bad/10 px-2.5 py-2 text-[11px] leading-relaxed text-bad">
          {erro}
        </p>
      )}

      <div className="mt-3">
        <label htmlFor="descricao-marca" className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
          Descrição
        </label>
        <textarea
          id="descricao-marca"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setSalvo(false);
          }}
          rows={4}
          placeholder="Clique em Estudar o site, ou escreva aqui o que a empresa faz."
          className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] leading-relaxed text-ink placeholder:text-faint"
        />
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={salvar}
            disabled={pendente || texto === (descricao ?? "")}
            className="inline-flex min-h-8 items-center rounded-lg border border-line px-3 text-[12px] text-dim transition-colors hover:border-line2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            Salvar descrição
          </button>
          {salvo && <span className="text-[11px] text-ok">salvo</span>}
          {quando && (
            <span className="text-[11px] text-faint">
              estudado por {cargo} em {fmtDate(quando)}
            </span>
          )}
        </div>
      </div>

      {dossie && (
        <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
          <Lista titulo="O que vende" itens={dossie.oferta} />
          <Lista titulo="Diferenciais" itens={dossie.diferenciais} />
          <Lista titulo="Palavras da casa" itens={dossie.termos} />
          <Lista titulo="Não usar" itens={dossie.evitar} />
          {dossie.publico && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Para quem</p>
              <p className="mt-1 text-[11px] leading-relaxed text-dim">{dossie.publico}</p>
            </div>
          )}
          {/* As lacunas aparecem de propósito. O que o site não diz, o agente
              também não sabe, e esconder isso faria o dossiê parecer completo
              quando não está. */}
          {dossie.lacunas.length > 0 && (
            <div className="sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-warn">
                O site não deixa claro
              </p>
              <ul className="mt-1 space-y-0.5">
                {dossie.lacunas.map((l) => (
                  <li key={l} className="text-[11px] leading-relaxed text-faint">
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
