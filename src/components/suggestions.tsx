"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import Link from "next/link";
import {
  acceptSuggestion,
  dismissSuggestion,
  dismissSuggestions,
  clearBrandSuggestions,
  updateSuggestionAction,
} from "@/app/(app)/sugestoes/actions";
import { TIPO, readableOn } from "@/lib/ui";
import { btnPrimary, btnGhost, inputCls } from "@/components/ui";

type BrandLite = { id: string; slug: string; nome: string; cor_principal: string; avatar?: string | null };
type Grupo = "noticia" | "concorrente" | "twitter";
type Suggestion = {
  id: string;
  brand_id: string;
  grupo: Grupo;
  titulo: string | null;
  angulo: string | null;
  legenda: string;
  formato: string | null;
  analista: string | null;
  ref_url: string | null;
  ref_label: string | null;
  imagem_prompt: string | null;
  hashtags: string[];
  status: string;
  created_at: string;
};
type Tab = "noticia" | "concorrente" | "twitter" | "youtube";
type Meta = { rss: number; competitors: number; warnings?: string[] };
type Verdict = { gestor: string; escolhas: { titulo: string; por_que: string }[]; ajustes: string; feedback_time: string };

// ícone de cada fonte de sugestão
const ICONE_FONTE: Record<string, React.ReactNode> = {
  noticia: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5" />
    </svg>
  ),
  concorrente: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0M16 4.8a3.2 3.2 0 0 1 0 6.4M18 14.4A6 6 0 0 1 21 20" />
    </svg>
  ),
  twitter: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4l16 16M20 4 4 20" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="18" height="12" rx="3" /><path d="M10.5 9.5v5l4-2.5-4-2.5z" />
    </svg>
  ),
};

const TABS: { v: Tab; label: string; ready: boolean }[] = [
  { v: "noticia", label: "Notícias", ready: true },
  { v: "concorrente", label: "Concorrentes", ready: true },
  { v: "twitter", label: "Twitter/X", ready: true },
  { v: "youtube", label: "YouTube", ready: false },
];
const PHRASES = ["lendo as notícias", "olhando os concorrentes", "pensando no ângulo", "escrevendo a legenda", "imaginando a imagem"];

// D28: nota de adequacao 0-100 calculada do que a sugestao traz (legenda, hashtags, angulo, imagem, fonte)
function adequacao(s: Suggestion): number {
  let n = 0;
  const len = s.legenda?.length ?? 0;
  if (len >= 80 && len <= 900) n += 35;
  else if (len > 0) n += 15;
  const tags = s.hashtags ?? [];
  if (tags.length >= 2 && tags.length <= 8) n += 15;
  if (s.angulo) n += 15;
  if (s.imagem_prompt) n += 15;
  if (s.ref_url) n += 10;
  if (s.titulo) n += 10;
  return Math.min(100, n);
}

export function Suggestions({
  brands,
  initial,
  analystNames,
}: {
  brands: BrandLite[];
  initial: Suggestion[];
  analystNames: string[];
}) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [tab, setTab] = useState<Tab>("noticia");
  const [items, setItems] = useState<Suggestion[]>(initial);
  const [loading, setLoading] = useState<Tab | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [gestorBusy, setGestorBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; field: "legenda" | "hashtags" | "prompt" } | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // D28: cartoes de nota baixa ficam recolhidos ate o usuario abrir
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  // D29: sugestoes que ja viraram rascunho: ficam na tela com o vinculo de origem
  const [criados, setCriados] = useState<Set<string>>(new Set());
  // M18: deslizar o cartao para a esquerda descarta a sugestao
  const toque = useRef<number | null>(null);

  const brand = brands.find((b) => b.id === brandId);
  const brandItems = items.filter((s) => s.brand_id === brandId);
  const tabItems =
    tab === "noticia" || tab === "concorrente" || tab === "twitter"
      ? brandItems.filter((s) => s.grupo === tab)
      : [];

  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => setTick((t) => t + 1), 1400);
    return () => clearInterval(id);
  }, [loading]);
  const names = analystNames.length ? analystNames : ["O time"];
  const liveStatus = `${names[tick % names.length]} está ${PHRASES[tick % PHRASES.length]}…`;

  async function gerar(fonte: Tab, feedback?: string) {
    if (!brand) return setError("Selecione uma marca.");
    if (fonte !== "noticia" && fonte !== "concorrente" && fonte !== "twitter") return;
    setError(null);
    setLoading(fonte);
    setVerdict(null);
    try {
      const r = await fetch("/api/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand_id: brand.id, fonte, feedback }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "falhou");
      const novas: Suggestion[] = [...(data.noticias ?? []), ...(data.concorrentes ?? []), ...(data.twitters ?? [])];
      setItems((prev) => [...novas, ...prev]);
      setMeta(data.meta as Meta);
    } catch (e) {
      setError(e instanceof Error ? e.message : "falhou");
    } finally {
      setLoading(null);
    }
  }

  const withBusy = async (id: string, fn: () => Promise<void>) => {
    setBusy((s) => new Set(s).add(id));
    try {
      await fn();
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  };
  const aceitar = (id: string) =>
    withBusy(id, async () => {
      const res = await acceptSuggestion(id);
      if (res.ok) setCriados((c) => new Set(c).add(id));
      else setError(res.error);
    });
  const apagar = (id: string) =>
    withBusy(id, async () => {
      await dismissSuggestion(id);
      setItems((prev) => prev.filter((s) => s.id !== id));
    });
  async function apagarSelecionadas() {
    const ids = [...selected];
    if (!ids.length) return;
    await dismissSuggestions(ids);
    setItems((prev) => prev.filter((s) => !selected.has(s.id)));
    setSelected(new Set());
  }
  async function limparMarca() {
    if (!brand) return;
    await clearBrandSuggestions(brand.id);
    setItems((prev) => prev.filter((s) => s.brand_id !== brand.id));
    setSelected(new Set());
  }
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  function startEdit(s: Suggestion, field: "legenda" | "hashtags" | "prompt") {
    setEditing({ id: s.id, field });
    setDraft(field === "hashtags" ? (s.hashtags ?? []).join(" ") : field === "prompt" ? s.imagem_prompt ?? "" : s.legenda);
  }
  async function saveEdit() {
    if (!editing) return;
    const { id, field } = editing;
    const patch =
      field === "hashtags"
        ? { hashtags: draft.split(/[\s,]+/).map((h) => h.replace(/^#/, "").trim()).filter(Boolean) }
        : field === "prompt"
          ? { imagem_prompt: draft }
          : { legenda: draft };
    setItems((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setEditing(null);
    await updateSuggestionAction(id, patch);
  }
  const isEditing = (id: string, f: string) => editing?.id === id && editing.field === f;

  async function ativarGestor() {
    if (!brand) return;
    setError(null);
    setGestorBusy(true);
    try {
      const noticias = brandItems.filter((s) => s.grupo === "noticia");
      const concorrentes = brandItems.filter((s) => s.grupo === "concorrente");
      const r = await fetch("/api/ai/manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand_id: brand.id, noticias, concorrentes }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "falhou");
      setVerdict(data as Verdict);
    } catch (e) {
      setError(e instanceof Error ? e.message : "falhou");
    } finally {
      setGestorBusy(false);
    }
  }

  // D28: nota abaixo de 50 vira uma linha recolhida
  const card = (s: Suggestion) => {
    if (criados.has(s.id)) {
      return (
        <div key={s.id} className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-md border border-ok/40 bg-panel2 px-3 py-2 text-xs">
            <span className="text-ok">rascunho criado a partir desta sugestão</span>
            <Link href="/posts" className="text-info hover:underline">ver em Posts →</Link>
          </div>
          {cardCompleto(s)}
        </div>
      );
    }
    const nota = adequacao(s);
    if (nota >= 50 || abertas.has(s.id)) return cardCompleto(s);
    return (
      <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-line bg-panel px-4 py-2.5">
        <span className="min-w-0 truncate text-sm text-dim">{s.titulo || "Ideia"}</span>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-[11px] text-bad">adequação {nota}/100</span>
          <button type="button" onClick={() => setAbertas((a) => new Set(a).add(s.id))} className="text-xs text-info hover:underline">
            mostrar
          </button>
        </div>
      </div>
    );
  };

  const cardCompleto = (s: Suggestion) => (
    <div
      key={s.id}
      onTouchStart={(e) => {
        toque.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const x0 = toque.current;
        toque.current = null;
        if (x0 === null) return;
        if (e.changedTouches[0].clientX - x0 < -80) apagar(s.id);
      }}
      className="grid gap-4 rounded-lg border border-line bg-panel p-4 md:grid-cols-2 md:gap-6"
    >
      {/* coluna esquerda: a postagem (editável), dentro de uma moldura igual à da prévia */}
      <div className="flex flex-col rounded-md border border-line p-4">
        <div className="flex items-start justify-between gap-2 border-b border-line/60 pb-3">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} className="mt-1 accent-ink" />
            <span className="text-sm font-medium text-ink">{s.titulo || "Ideia"}</span>
          </label>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-faint">{TIPO[s.formato ?? "image"] ?? s.formato}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${adequacao(s) >= 70 ? "text-ok" : "text-warn"}`}>nota {adequacao(s)}</span>
            <span className="rounded-full bg-panel2 px-2 py-0.5 text-[11px] text-dim">{s.grupo === "noticia" ? "Notícia" : s.grupo === "concorrente" ? "Concorrente" : "X"}</span>
            <button type="button" onClick={() => apagar(s.id)} disabled={busy.has(s.id)} title="Apagar" className="grid h-6 w-6 place-items-center rounded-full text-faint hover:bg-panel2 hover:text-bad disabled:opacity-40">
              ×
            </button>
          </div>
        </div>
        {s.analista && <div className="mt-0.5 pl-6 text-[11px] text-info">por {s.analista}</div>}
        {s.angulo && <p className="mt-1.5 pl-6 text-xs text-dim">{s.angulo}</p>}

        {/* legenda editável */}
        {isEditing(s.id, "legenda") ? (
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={saveEdit}
            rows={4}
            className={`${inputCls} mt-3 text-sm`}
          />
        ) : (
          <p onDoubleClick={() => startEdit(s, "legenda")} title="dois cliques pra editar" className="mt-3 cursor-text whitespace-pre-wrap pl-6 text-sm text-ink">
            {s.legenda}
          </p>
        )}

        {/* hashtags editáveis */}
        {isEditing(s.id, "hashtags") ? (
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={saveEdit} className={`${inputCls} mt-2 text-xs`} />
        ) : (
          <div onDoubleClick={() => startEdit(s, "hashtags")} title="dois cliques pra editar" className="mt-2 flex cursor-text flex-wrap gap-1 pl-6">
            {(s.hashtags ?? []).length ? (
              s.hashtags.map((h) => (
                <span key={h} className="rounded-full bg-panel2 px-2 py-0.5 text-[11px] text-info">#{h}</span>
              ))
            ) : (
              <span className="text-[11px] text-faint">sem hashtags (2 cliques pra adicionar)</span>
            )}
          </div>
        )}

        {/* rodapé: origem à esquerda e a ação à direita, na mesma altura */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pl-6 pt-4">
          {s.ref_url ? (
            <a href={s.ref_url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1 text-xs text-info hover:underline">
              {s.grupo === "noticia" ? "ver notícia original" : `ver post de ${s.ref_label ?? "concorrente"}`} ↗
            </a>
          ) : (
            <span />
          )}
          <button type="button" onClick={() => aceitar(s.id)} disabled={busy.has(s.id) || criados.has(s.id)} className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs text-dim hover:border-ok/50 hover:text-ok disabled:opacity-50">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M12 11v6M9 14h6" /></svg>
            {busy.has(s.id) ? "criando…" : "Transformar em rascunho"}
          </button>
        </div>
      </div>

      {/* D29: a coluna da direita mostra o rascunho gerado a partir desta sugestao (vinculo de origem) */}
      {criados.has(s.id) ? (
        <div className="space-y-2 overflow-hidden rounded-lg border border-ok/40 bg-panel2/40 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ok">Rascunho gerado</span>
            <Link href="/posts" className="text-info hover:underline">abrir em Posts →</Link>
          </div>
          <p className="text-[11px] text-faint">Criado a partir desta sugestão · {brand?.nome ?? "marca"} · status: rascunho</p>
          <div className="whitespace-pre-wrap text-sm text-ink">{s.legenda}</div>
          {(s.hashtags ?? []).length > 0 && <div className="text-xs text-info">{s.hashtags.map((h) => `#${h}`).join(" ")}</div>}
          <p className="text-[11px] text-faint">{s.imagem_prompt ? "Arte: prompt definido; gere a imagem em Posts" : "Arte: sem prompt ainda"}</p>
        </div>
      ) : (
      /* coluna direita: preview (imagem = prompt) */
      <div className="overflow-hidden rounded-lg border border-line bg-panel2/40">
        <div className="flex items-center gap-2 px-3 py-2">
          {brand?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.avatar} alt="" referrerPolicy="no-referrer" className="h-6 w-6 rounded-full object-cover" />
          ) : (
            <span className="grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold" style={{ background: brand?.cor_principal, color: readableOn(brand?.cor_principal ?? "#000") }}>
              {(brand?.slug[0] ?? "?").toUpperCase()}
            </span>
          )}
          <span className="text-xs font-semibold text-ink">{brand?.slug}</span>
        </div>
        {/* área da imagem = prompt (editável) */}
        <div className="border-y border-line bg-panel px-3 py-3">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-faint">prompt da imagem (2 cliques pra editar)</div>
          {isEditing(s.id, "prompt") ? (
            <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={saveEdit} rows={4} className={`${inputCls} text-xs`} />
          ) : (
            <p onDoubleClick={() => startEdit(s, "prompt")} className="cursor-text whitespace-pre-wrap text-xs text-dim">
              {s.imagem_prompt || "sem prompt (2 cliques pra escrever)"}
            </p>
          )}
        </div>
        <div className="px-3 py-2 text-xs leading-snug text-ink">
          <span className="font-semibold">{brand?.slug} </span>
          {s.legenda}
          {(s.hashtags ?? []).length > 0 && <span className="text-info"> {s.hashtags.map((h) => `#${h}`).join(" ")}</span>}
        </div>
      </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* marca */}
      <div>
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-faint">Marca</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {brands.map((b) => {
            const on = brandId === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBrandId(b.id)}
                aria-pressed={on}
                className={`relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  on ? "border-warn bg-panel2 text-ink" : "border-line bg-panel text-dim hover:border-line2 hover:text-ink"
                }`}
              >
                <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: b.cor_principal }} />
                <Avatar src={b.avatar} nome={b.nome} cor={b.cor_principal} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.nome}</span>
                {on && <span className="h-2 w-2 shrink-0 rounded-full bg-warn" aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>

      {/* abas por fonte, com o botão de gerar ao lado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex max-w-full flex-wrap overflow-hidden rounded-xl border border-line bg-panel">
        {TABS.map((t) => {
          const n =
            t.v === "noticia" || t.v === "concorrente" || t.v === "twitter"
              ? brandItems.filter((s) => s.grupo === t.v).length
              : 0;
          return (
            <button
              key={t.v}
              type="button"
              onClick={() => setTab(t.v)}
              className={`flex h-11 items-center gap-2 border-r border-line px-4 text-sm font-medium transition-colors last:border-r-0 ${
                tab === t.v ? "bg-panel2 text-ink" : "text-faint hover:bg-panel2/60 hover:text-dim"
              }`}
            >
              <span className={tab === t.v ? "text-warn" : "text-faint"} aria-hidden>
                {ICONE_FONTE[t.v]}
              </span>
              {t.label}
              {t.ready && n > 0 && (
                <span className="rounded-full bg-panel3 px-1.5 text-[11px] leading-[18px] text-dim">{n}</span>
              )}
              {!t.ready && <span className="rounded-full border border-line px-1.5 text-[10px] text-faint">em breve</span>}
            </button>
          );
        })}
      </div>
        {tab !== "youtube" && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => gerar(tab)} disabled={loading === tab} className={`${btnPrimary} inline-flex items-center gap-2`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M7 8.5h6M7 12h10M7 15.5h10" /></svg>
              {loading === tab
                ? "o time está analisando…"
                : `Gerar sugestões de ${tab === "noticia" ? "notícias" : tab === "twitter" ? "tweets" : "concorrentes"}`}
            </button>
            {loading === tab && (
              <span className="animate-pulse text-sm text-info">{liveStatus}</span>
            )}
            {meta && loading !== tab && (
              <span className="text-xs text-faint">
                Última: {meta.rss} notícia(s), {meta.competitors} post(s).
                {meta.warnings?.length ? ` (${meta.warnings.join("; ")})` : ""}
              </span>
            )}
          </div>
        )}
      </div>

      {error && <p className="rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad">{error}</p>}

      {tab === "youtube" ? (
        <p className="rounded-lg border border-dashed border-line bg-panel/30 px-4 py-8 text-center text-sm text-faint">
          Sugestões a partir do YouTube precisam de uma YouTube Data API key configurada. Assim que
          cadastrarmos, esta aba gera igual às outras.
        </p>
      ) : (
        <>

          {/* gestor no topo */}
          <section className="rounded-lg border border-line bg-panel/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Gestor</h2>
                <p className="mt-0.5 text-xs text-dim">Revisa as ideias desta marca, escolhe as melhores e dá feedback.</p>
              </div>
              <button type="button" onClick={ativarGestor} disabled={gestorBusy || brandItems.length === 0} className={`${btnGhost} inline-flex h-10 items-center gap-2 leading-none`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><path d="m16 11 2 2 4-4" /></svg>
                {gestorBusy ? "gestor analisando…" : "Ativar gestor"}
              </button>
            </div>
            {verdict && (
              <div className="mt-4 space-y-3 text-sm">
                <div className="text-xs text-info">Análise de {verdict.gestor}</div>
                {verdict.escolhas?.length > 0 && (
                  <ul className="space-y-1">
                    {verdict.escolhas.map((e, i) => (
                      <li key={i} className="text-ink">
                        <span className="font-medium">{e.titulo}</span>
                        {e.por_que && <span className="text-dim">, {e.por_que}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {verdict.ajustes && <p className="whitespace-pre-wrap text-dim">{verdict.ajustes}</p>}
                {verdict.feedback_time && (
                  <div>
                    <p className="whitespace-pre-wrap text-dim">{verdict.feedback_time}</p>
                    <button type="button" onClick={() => gerar(tab, verdict.feedback_time)} disabled={loading === tab} className="mt-2 rounded-md border border-line px-3 py-1.5 text-xs text-dim hover:text-ink disabled:opacity-50">
                      {loading === tab ? "refazendo…" : "Refazer esta aba com o feedback"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* gestão da seleção */}
          {tabItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-faint">{tabItems.length} nesta aba</span>
              {selected.size > 0 && (
                <button type="button" onClick={apagarSelecionadas} className="text-dim hover:text-bad">
                  apagar selecionadas ({selected.size})
                </button>
              )}
              <span className="text-line2">·</span>
              <button type="button" onClick={limparMarca} className="text-dim hover:text-bad">
                limpar tudo desta marca
              </button>
            </div>
          )}

          {tabItems.length === 0 && loading !== tab ? (
            <p className="rounded-lg border border-dashed border-line bg-panel/30 px-4 py-8 text-center text-sm text-faint">
              Nenhuma sugestão de {tab === "noticia" ? "notícias" : tab === "twitter" ? "tweets" : "concorrentes"} pra {brand?.nome}. Clique em Gerar.
            </p>
          ) : (
            <div className="space-y-3">{tabItems.map(card)}</div>
          )}
        </>
      )}
    </div>
  );
}
