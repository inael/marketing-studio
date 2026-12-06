import Link from "next/link";
import { listPosts, type Post } from "@/server/posts";
import { listAllBrands } from "@/server/brands";
import { BrandDot } from "@/components/ui";
import { WorkflowCard, type CardWorkflow } from "@/components/workflow-card";
import {
  acoesDaEtapa,
  colunaDe,
  DEPARTAMENTO_DA_COLUNA,
  DEPARTAMENTOS,
  esperaHumano,
  quemFaz,
  ROTULO_TRILHA,
  TRILHAS,
  type ColunaWorkflow,
  type Departamento,
  type Etapa,
  type Trilha,
  ETAPAS,
} from "@/server/workflow";
import { getCiclo } from "@/server/settings";
import { horaLocal, marcosDaJanela, prazoNaJanela } from "@/server/ciclo";
import { ciclosAvulsosRecentes } from "@/server/ciclos-db";
import { resolverCiclo } from "@/server/ciclo";
import { RelogioCiclo, Regressivo } from "@/components/relogio-ciclo";

export const dynamic = "force-dynamic";

// Workflow da operação: entrada -> adaptação -> redação -> revisão de marca -> aprovação do supervisor -> design
// -> revisão da arte -> aprovação da arte -> pronta -> agendado -> publicado.
const COLUNAS: { key: ColunaWorkflow; label: string; dot: string }[] = [
  { key: "entrada", label: "Entrada", dot: "#6a6a72" },
  { key: "adaptacao", label: "Adaptação", dot: "#6a6a72" },
  { key: "redacao", label: "Redação", dot: "#6a6a72" },
  { key: "revisao", label: "Revisão de marca", dot: "#a78bfa" },
  { key: "aprovacao", label: "Aprovação do supervisor", dot: "#fbbf24" },
  { key: "design", label: "Design", dot: "#6a6a72" },
  { key: "pronta", label: "Pronta", dot: "#34d399" },
  { key: "agendado", label: "Agendado", dot: "#fbbf24" },
  { key: "publicado", label: "Publicado", dot: "#60a5fa" },
  { key: "falhou", label: "Falhou", dot: "#fb7185" },
];

function trilhaValida(v: string | undefined): Trilha | null {
  return (TRILHAS as readonly string[]).includes(v ?? "") ? (v as Trilha) : null;
}

function depValido(v: string | undefined): Departamento | null {
  return DEPARTAMENTOS.some((d) => d.key === v) ? (v as Departamento) : null;
}

export default async function WorkflowPage({
  searchParams,
}: {
  searchParams: Promise<{ marca?: string; trilha?: string; dep?: string }>;
}) {
  const { marca, trilha: trilhaParam, dep: depParam } = await searchParams;
  const trilhaSel = trilhaValida(trilhaParam);
  const depSel = depValido(depParam);
  const agora = new Date();
  const [posts, marcas, ciclo, avulsos] = await Promise.all([
    listPosts(),
    listAllBrands(),
    getCiclo(),
    ciclosAvulsosRecentes(agora),
  ]);
  // o relógio que vale agora: avulso em andamento ganha do horário agendado
  const resolucao = resolverCiclo(ciclo, avulsos, agora);
  const janela = resolucao?.janela ?? null;
  const limiteEtapa = janela ? marcosDaJanela(ciclo, janela) : null;
  const avulsoEmCurso = avulsos.find((c) => agora >= c.inicio && agora <= c.fim) ?? null;
  const ativas = marcas.filter((m) => m.ativo);
  const marcaSel = ativas.find((m) => m.slug === marca) ?? null;
  const porId = new Map(marcas.map((m) => [m.id, m]));

  const url = (slug: string | null, t: Trilha | null, d: Departamento | null = depSel) => {
    const q = new URLSearchParams();
    if (slug) q.set("marca", slug);
    if (t) q.set("trilha", t);
    if (d) q.set("dep", d);
    const s = q.toString();
    return s ? `/workflow?${s}` : "/workflow";
  };

  const visiveis = posts
    .filter((p) => !p.deleted_at)
    .filter((p) => (marcaSel ? p.brand_id === marcaSel.id : true))
    .filter((p) => (trilhaSel ? (p as Post & { trilha?: string }).trilha === trilhaSel : true));

  const porColuna = new Map<ColunaWorkflow, CardWorkflow[]>(COLUNAS.map((c) => [c.key, []]));
  const ordenados = [...visiveis].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  for (const p of ordenados as (Post & {
    etapa?: string;
    etapa_motivo?: string | null;
    trilha?: string;
    etapa_desde?: string | null;
  })[]) {
    const coluna = colunaDe(p.status, p.etapa);
    const marcaDoPost = porId.get(p.brand_id);
    const emRascunho = p.status === "draft";
    const etapa = (p.etapa ?? "entrada") as Etapa;
    const trilha = (trilhaValida(p.trilha) ?? "organico") as Trilha;
    // o relógio é o do ciclo do dia, igual para todos. Só corre enquanto a
    // demanda está em produção: depois de aprovada quem manda é o agendamento
    const prazo = emRascunho && janela ? prazoNaJanela(etapa, ciclo, janela, agora) : null;
    const card: CardWorkflow = {
      id: p.id,
      titulo: (p.legenda || "(sem legenda)").split("\n")[0],
      marca: marcaDoPost ? { nome: marcaDoPost.nome, cor: marcaDoPost.cor_principal } : null,
      arte: p.media?.[0] ?? null,
      data: coluna === "agendado" && p.scheduled_at ? p.scheduled_at : p.updated_at,
      etapa,
      trilha,
      quem: emRascunho ? quemFaz(etapa, trilha) : "Publicação",
      motivo: emRascunho ? (p.etapa_motivo ?? null) : null,
      erro: p.erro ?? null,
      falhou: p.status === "failed",
      acoes: emRascunho ? acoesDaEtapa(etapa) : [],
      prazo,
      esperaHumano: emRascunho && esperaHumano(etapa),
      prazoHora: prazo ? horaLocal(prazo.limiteISO, ciclo.timezone) : "",
    };
    porColuna.get(coluna)?.push(card);
  }

  // dentro da coluna, o mais apertado primeiro: quem está atrasado aparece no
  // topo, e não enterrado embaixo de quem acabou de chegar
  for (const lista of porColuna.values()) {
    lista.sort((a, b) => {
      const ta = a.prazo ? new Date(a.prazo.limiteISO).getTime() : Infinity;
      const tb = b.prazo ? new Date(b.prazo.limiteISO).getTime() : Infinity;
      return ta - tb;
    });
  }

  const atrasados = [...porColuna.values()].flat().filter((c) => c.prazo?.estado === "estourado").length;
  const aguardandoGerente = [...porColuna.values()].flat().filter((c) => c.esperaHumano).length;

  const btnGhostW =
    "inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm text-dim transition-colors hover:border-line2 hover:text-ink";
  const btnPrimW =
    "inline-flex min-h-10 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-canvas transition-opacity hover:opacity-90";
  const ICONE_BTN = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "aria-hidden": true,
    className: "h-4 w-4",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-6 w-6 text-ink" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3.5 6.5 1.8 1.8 2.7-3M3.5 12.5l1.8 1.8 2.7-3M3.5 18.5l1.8 1.8 2.7-3M11 6h9.5M11 12.5h9.5M11 18.5h9.5" />
          </svg>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Workflow</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/posts" className={btnGhostW}>
            <svg {...ICONE_BTN}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            Lista
          </Link>
          <Link href="/marcas" className={btnGhostW}>
            <svg {...ICONE_BTN}><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M4.9 7l2.1 1.2M17 15.8l2.1 1.2M4.9 17l2.1-1.2M17 8.2l2.1-1.2" /></svg>
            Configurações
          </Link>
          <Link href="/criar" className={btnPrimW}>
            <svg {...ICONE_BTN}><path d="m5 12.5 4 4 10-10" /></svg>
            Adicionar demanda
          </Link>
        </div>
      </header>

      <div className="space-y-2">
        {ativas.length > 1 && (
          <nav aria-label="Filtrar por marca" className="flex flex-wrap gap-1.5">
            <Link href={url(null, trilhaSel)} aria-current={marcaSel ? undefined : "page"} className={`rounded-full border px-3 py-1 text-xs ${marcaSel ? "border-line text-dim hover:text-ink" : "border-ink bg-ink text-canvas"}`}>
              Todas as marcas
            </Link>
            {ativas.map((m) => (
              <Link
                key={m.slug}
                href={url(m.slug, trilhaSel)}
                aria-current={marcaSel?.slug === m.slug ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${marcaSel?.slug === m.slug ? "border-ink bg-ink text-canvas" : "border-line text-dim hover:text-ink"}`}
              >
                <BrandDot color={m.cor_principal} size={7} />
                {m.nome}
              </Link>
            ))}
          </nav>
        )}
        <nav aria-label="Filtrar por trilha" className="flex flex-wrap gap-1.5">
          <Link href={url(marcaSel?.slug ?? null, null)} aria-current={trilhaSel ? undefined : "page"} className={`rounded-full border px-3 py-1 text-xs ${trilhaSel ? "border-line text-dim hover:text-ink" : "border-ink bg-ink text-canvas"}`}>
            Todas as trilhas
          </Link>
          {TRILHAS.map((t) => (
            <Link
              key={t}
              href={url(marcaSel?.slug ?? null, t)}
              aria-current={trilhaSel === t ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-xs ${trilhaSel === t ? "border-ink bg-ink text-canvas" : "border-line text-dim hover:text-ink"}`}
            >
              {ROTULO_TRILHA[t]}
            </Link>
          ))}
        </nav>
      </div>

      {ciclo.ativo && janela && resolucao && (
        <RelogioCiclo
          inicioISO={janela.inicio.toISOString()}
          fimISO={janela.fim.toISOString()}
          horaInicio={horaLocal(janela.inicio, ciclo.timezone)}
          horaFim={horaLocal(janela.fim, ciclo.timezone)}
          estado={resolucao.estado}
          origem={janela.origem}
          proximaHora={resolucao.proxima ? horaLocal(resolucao.proxima.inicio, ciclo.timezone) : null}
          postsAlvo={janela.postsAlvo ?? ciclo.postsPorCiclo}
          temAvulso={Boolean(avulsoEmCurso)}
          atrasados={atrasados}
          aguardandoGerente={aguardandoGerente}
        />
      )}

      {/* Abas por departamento: cada aba abre o quadro daquele time. "Todos"
          mostra o fluxo inteiro, da entrada ao publicado, numa faixa só. */}
      <nav aria-label="Departamentos" className="flex flex-wrap items-stretch gap-1 border-b border-line">
        {[{ key: null, label: "Todos", descricao: "o fluxo inteiro, da entrada ao ar" }, ...DEPARTAMENTOS].map((d) => {
          const key = d.key as Departamento | null;
          const cols = COLUNAS.filter((c) => !key || DEPARTAMENTO_DA_COLUNA[c.key] === key);
          const n = cols.reduce((soma, c) => soma + (porColuna.get(c.key)?.length ?? 0), 0);
          const ativo = depSel === key;
          return (
            <Link
              key={d.label}
              href={url(marcaSel?.slug ?? null, trilhaSel, key)}
              aria-current={ativo ? "page" : undefined}
              title={d.descricao}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm transition-colors ${
                ativo ? "border-ink font-semibold text-ink" : "border-transparent text-dim hover:text-ink"
              }`}
            >
              {d.label}
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${ativo ? "bg-ink text-canvas" : "bg-panel2 text-dim"}`}>
                {n}
              </span>
            </Link>
          );
        })}
      </nav>

      {(depSel ? DEPARTAMENTOS.filter((d) => d.key === depSel) : [null]).map((dep) => {
        const colunasVisiveis = COLUNAS.filter((c) => !dep || DEPARTAMENTO_DA_COLUNA[c.key] === dep.key);
        // o departamento fecha quando a última etapa dele fecha: é o horário em
        // que nada mais pode estar parado ali, se o dia for sair no prazo
        const etapasDoDep = dep
          ? ETAPAS.filter((e) => DEPARTAMENTO_DA_COLUNA[colunaDe("draft", e)] === dep.key)
          : [];
        const fechaDep =
          etapasDoDep.length && limiteEtapa
            ? etapasDoDep.map((e) => limiteEtapa[e]).reduce((a, b) => (a > b ? a : b))
            : null;

        return (
          <section key={dep?.key ?? "todos"} aria-label={dep?.label ?? "Fluxo inteiro"} className="space-y-3">
            {dep && (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-xs text-faint">{dep.descricao}</span>
                {ciclo.ativo && fechaDep && (
                  <span className="ml-auto inline-flex items-baseline gap-1.5 text-xs">
                    <span className="text-faint">fecha {horaLocal(fechaDep, ciclo.timezone)}</span>
                    <Regressivo
                      alvoISO={fechaDep.toISOString()}
                      rotuloFixo=""
                      prefixo="em "
                      className={`font-semibold tabular-nums ${agora > fechaDep ? "text-bad" : "text-ink"}`}
                    />
                  </span>
                )}
              </div>
            )}

            {/* Kanban na horizontal: colunas de largura fixa lado a lado e
                rolagem no eixo x. Empilhar em grid fazia a coluna encolher até
                o card não caber, e o fluxo deixava de se ler da esquerda para a
                direita, que é como a operação pensa o trabalho. */}
            <div className="-mx-1 overflow-x-auto px-1 pb-3">
              <div className="flex items-start gap-3">
                {colunasVisiveis.map((col) => {
                  const lista = porColuna.get(col.key) ?? [];
                  const atrasadosNaColuna = lista.filter((c) => c.prazo?.estado === "estourado").length;
                  return (
                    <section
                      key={col.key}
                      aria-label={col.label}
                      className="flex w-[19rem] shrink-0 flex-col rounded-xl border border-line bg-panel"
                    >
                      <header className="sticky top-0 z-10 rounded-t-xl border-b border-line bg-panel px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: col.dot }} />
                          <span className="truncate text-sm font-semibold text-ink">{col.label}</span>
                          <span className="ml-auto rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] font-medium text-dim">
                            {lista.length}
                          </span>
                        </div>
                        {atrasadosNaColuna > 0 && (
                          <div className="mt-1 text-[11px] text-bad">{atrasadosNaColuna} fora do prazo</div>
                        )}
                      </header>

                      <ul className="flex max-h-[70vh] flex-1 flex-col gap-3 overflow-y-auto p-3">
                        {lista.length === 0 && (
                          <li className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-xs text-faint">
                            nenhuma demanda aqui
                          </li>
                        )}
                        {lista.slice(0, 30).map((card) => (
                          <WorkflowCard key={card.id} card={card} />
                        ))}
                        {lista.length > 30 && (
                          <li className="px-1 pt-1 text-center text-xs text-faint">+ {lista.length - 30} mais</li>
                        )}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
