"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCompetitor } from "@/app/(app)/marcas/actions";
import { btnGhost } from "@/components/ui";
import type { AnaliseMercado, Concorrente } from "@/server/mercado";

export type AnaliseProps = {
  brandId: string;
  slug: string;
  temSite: boolean;
  /** concorrentes já cadastrados, para não oferecer adicionar duas vezes */
  jaCadastrados: string[];
  inicial: { assinadoPor: string; cargo: string; quando: string; dados: AnaliseMercado } | null;
};

const data = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

function Selo({ c }: { c: Concorrente }) {
  // o que o modelo achou vs. o que a máquina conferiu: o site que não responde
  // é o sinal mais barato de nome inventado, e aparece sem rodeio.
  if (c.siteOk === false)
    return <span className="rounded border border-bad/30 bg-bad/10 px-1.5 py-0.5 text-[10px] text-bad">site não respondeu</span>;
  if (c.confianca === "baixa")
    return <span className="rounded border border-warn/30 bg-warn/10 px-1.5 py-0.5 text-[10px] text-warn">confirmar</span>;
  return null;
}

export function AnaliseMercadoPainel({ brandId, slug, temSite, jaCadastrados, inicial }: AnaliseProps) {
  const router = useRouter();
  const [dados, setDados] = useState(inicial);
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, startSalvar] = useTransition();
  const [adicionados, setAdicionados] = useState<string[]>([]);
  const jaDisparou = useRef(false);

  const analisar = useCallback(async () => {
    setRodando(true);
    setErro(null);
    try {
      const r = await fetch("/api/mercado/analisar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId }),
      });
      const d = await r.json();
      if (!r.ok) setErro(d.error ?? "não deu para analisar agora");
      else
        setDados({
          assinadoPor: d.analise.assinado_por,
          cargo: d.analise.cargo,
          quando: d.analise.created_at,
          dados: d.analise.dados,
        });
    } catch {
      setErro("falha ao chamar a análise");
    } finally {
      setRodando(false);
    }
  }, [brandId]);

  // dispara sozinha na primeira vez que a marca tem site e ainda não tem mapa.
  // É o que o cadastro promete: colocou o site, o analista já vai trabalhar.
  useEffect(() => {
    if (jaDisparou.current || dados || !temSite) return;
    jaDisparou.current = true;
    analisar();
  }, [analisar, dados, temSite]);

  function adicionar(username: string) {
    startSalvar(async () => {
      const r = await addCompetitor(brandId, slug, username);
      if (r.ok) {
        setAdicionados((l) => [...l, username]);
        router.refresh();
      } else setErro(r.error ?? "não deu para adicionar");
    });
  }

  const a = dados?.dados;
  const nacionais = a?.concorrentes.filter((c) => c.escopo === "nacional") ?? [];
  const locais = a?.concorrentes.filter((c) => c.escopo === "local") ?? [];

  const Cartao = ({ c }: { c: Concorrente }) => {
    const handle = c.instagram?.replace(/^@+/, "") ?? null;
    const jaTem = handle ? jaCadastrados.includes(handle) || adicionados.includes(handle) : false;
    const lider = a?.maisForte?.nome === c.nome;
    return (
      <li className={`rounded-lg border p-3 ${lider ? "border-warn/50 bg-warn/5" : "border-line bg-panel2"}`}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-sm font-medium text-ink">{c.nome}</span>
          {lider && (
            <span className="rounded bg-warn px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-canvas">
              mais forte
            </span>
          )}
          <Selo c={c} />
          {c.site && (
            <a
              href={/^https?:\/\//i.test(c.site) ? c.site : `https://${c.site}`}
              target="_blank"
              rel="noreferrer"
              className="truncate text-[11px] text-faint hover:text-info hover:underline"
            >
              {c.site.replace(/^https?:\/\//i, "")}
            </a>
          )}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-dim">
          <span className="font-medium text-ok">Forte:</span> {c.forte}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-dim">
          <span className="font-medium text-warn">Fraco:</span> {c.fraco}
        </p>
        {handle && (
          <div className="mt-2">
            {jaTem ? (
              <span className="text-[11px] text-faint">@{handle} já está nas fontes</span>
            ) : (
              <button
                type="button"
                onClick={() => adicionar(handle)}
                disabled={salvando}
                className="rounded-md border border-line px-2 py-1 text-[11px] text-dim transition-colors hover:text-ink disabled:opacity-50"
              >
                seguir @{handle} como concorrente
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <section className="mt-8 border-t border-line pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Mapa de concorrência</h2>
          <p className="mt-0.5 text-xs text-faint">
            Quem disputa esse mercado no Brasil e na cidade, com o que cada um faz bem e onde deixa espaço.
          </p>
        </div>
        <button type="button" onClick={analisar} disabled={rodando || !temSite} className={btnGhost}>
          {rodando ? "analisando…" : dados ? "Refazer análise" : "Analisar agora"}
        </button>
      </div>

      {!temSite && (
        <p className="mt-3 text-xs text-warn">Cadastre o site da marca acima: a análise parte dele.</p>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-xs text-bad">
          {erro}
        </p>
      )}
      {rodando && !dados && (
        <p className="mt-3 text-xs text-dim">
          Lendo o site e levantando o mercado. Costuma levar meio minuto.
        </p>
      )}

      {a && dados && (
        <div className="mt-4 space-y-5">
          <div className="rounded-lg border border-line bg-panel p-4">
            <p className="text-sm leading-relaxed text-dim">{a.resumo}</p>
            {a.maisForte && (
              <p className="mt-2 text-xs text-dim">
                <span className="font-medium text-ink">Mais forte: {a.maisForte.nome}.</span> {a.maisForte.porque}
              </p>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-faint">
                Nacionais ({nacionais.length})
              </h3>
              <ul className="space-y-2">
                {nacionais.map((c) => (
                  <Cartao key={c.nome} c={c} />
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-faint">
                {a.cidade ? `Em ${a.cidade}` : "Na cidade"} ({locais.length})
              </h3>
              {locais.length === 0 ? (
                <p className="text-xs text-faint">
                  Nenhum concorrente local com nome confiável. O analista preferiu não inventar.
                </p>
              ) : (
                <ul className="space-y-2">
                  {locais.map((c) => (
                    <Cartao key={c.nome} c={c} />
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-panel p-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-faint">Como nos posicionar</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink">{a.posicionamento.frase}</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-medium text-ok">Onde atacar</div>
                <ul className="mt-1 space-y-1">
                  {a.posicionamento.ondeAtacar.map((x) => (
                    <li key={x} className="text-xs leading-relaxed text-dim">
                      · {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[11px] font-medium text-warn">Onde não brigar agora</div>
                <ul className="mt-1 space-y-1">
                  {a.posicionamento.ondeNaoBrigar.map((x) => (
                    <li key={x} className="text-xs leading-relaxed text-dim">
                      · {x}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <p className="text-xs text-faint">
            Levantado por <span className="font-medium text-dim">{dados.assinadoPor}</span>, {dados.cargo}, em{" "}
            {data(dados.quando)}. Sem busca na web: parte do site da marca e do mercado que o analista conhece, e
            cada site foi testado de verdade.
            {a.descartados ? (
              <>
                {" "}
                <span className="text-dim">
                  {a.descartados} {a.descartados === 1 ? "nome foi descartado" : "nomes foram descartados"} por
                  serem palpite com domínio que não existe.
                </span>
              </>
            ) : null}{" "}
            O que está marcado para confirmar merece uma olhada antes de virar decisão.
          </p>
        </div>
      )}
    </section>
  );
}
