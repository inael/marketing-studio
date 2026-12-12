import { Fragment } from "react";
import Link from "next/link";
import { listPosts, type Post } from "@/server/posts";
import { listAllBrands } from "@/server/brands";
import { getMarcaAtivaSlug } from "@/server/marca-ativa";
import { WorkflowCard, type CardWorkflow } from "@/components/workflow-card";
import {
  acoesDaEtapa,
  colunaDe,
  COR_DEPARTAMENTO,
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
  historicoDosCards,
  type PassoHistorico,
} from "@/server/workflow";
import { checarEtapa, etapasAnteriores, type DadosDoCard } from "@/server/checklist";
import { nomeDoPilar } from "@/server/pilares";
import { jobsDosCards, TAREFA_DA_ETAPA, type Job } from "@/server/fila";
import { getCiclo, getSettings } from "@/server/settings";
import { horaLocal, marcosDaJanela, prazoDoCard } from "@/server/ciclo";
import { ciclosAvulsosRecentes } from "@/server/ciclos-db";
import { resolverCiclo } from "@/server/ciclo";
import { RelogioCiclo, Regressivo } from "@/components/relogio-ciclo";
import { GestorChave, type RetratoDoGestor } from "@/components/gestor-chave";
import { retratoDoGestor } from "@/server/avatar-pixel";
import { gestorDaCasa, pareceresDosCards } from "@/server/gestor";
import { modoDoGestor } from "@/server/gestor-modo";

export const dynamic = "force-dynamic";

// Workflow da operação: entrada -> adaptação -> redação -> revisão de marca -> aprovação do supervisor -> design
// -> revisão da arte -> aprovação da arte -> pronta -> agendado -> publicado.
// `passo` numera a ordem do fluxo. Revisão e Aprovação aparecem duas vezes
// (uma para a copy, outra para a arte), por isso trazem dois números: é o
// mesmo balcão, visitado em dois momentos. Sem isso ninguém adivinha que
// "Enviar para redação", na Adaptação, joga o card para a aba seguinte.
const COLUNAS: { key: ColunaWorkflow; label: string; passo: string; desc: string }[] = [
  { key: "entrada", label: "Entrada", passo: "1", desc: "o assunto chegou e ainda não foi trabalhado" },
  { key: "adaptacao", label: "Adaptação", passo: "2", desc: "o ângulo é ajustado ao público da marca" },
  { key: "redacao", label: "Redação", passo: "3", desc: "a legenda é escrita" },
  { key: "revisao", label: "Revisão de marca", passo: "4 e 7", desc: "confere tom de voz e marca, na copy e depois na arte" },
  { key: "aprovacao", label: "Aprovação do supervisor", passo: "5 e 8", desc: "alguém decide: aprova ou devolve com motivo" },
  { key: "design", label: "Design", passo: "6", desc: "a arte é produzida" },
  { key: "pronta", label: "Pronta", passo: "9", desc: "aprovada, esperando horário" },
  { key: "agendado", label: "Agendado", passo: "", desc: "tem data e hora marcadas" },
  { key: "publicado", label: "Publicado", passo: "", desc: "no ar" },
  { key: "falhou", label: "Falhou", passo: "", desc: "a publicação deu erro" },
];

function trilhaValida(v: string | undefined): Trilha | null {
  return (TRILHAS as readonly string[]).includes(v ?? "") ? (v as Trilha) : null;
}

/**
 * O estado real do card: quem está trabalhando nele, o que falta nesta etapa e
 * o que ficou para trás.
 *
 * Os itens são conferidos nos dados do próprio post, não num campo de
 * "progresso" que alguém teria de lembrar de atualizar. Dado que não existe no
 * banco não vira tique.
 */
function andamentoDo(
  p: Post & { assunto?: string | null; justificativa?: string | null },
  etapa: Etapa,
  emRascunho: boolean,
  job: Job | undefined,
  historico: PassoHistorico[]
): Pick<CardWorkflow, "job" | "checklist" | "anteriores"> {
  const dados: DadosDoCard = {
    assunto: p.assunto ?? null,
    justificativa: p.justificativa ?? null,
    fonte: p.fonte_label ?? p.fonte_url ?? null,
    legenda: p.legenda ?? "",
    temArte: (p.media ?? []).length > 0,
    aprovadoPor: p.aprovado_por ?? null,
    agendadoPara: p.scheduled_at ?? null,
  };

  // quem moveu o card para FORA de cada etapa: é a prova de que ela terminou
  const saidaDe = new Map<string, PassoHistorico>();
  for (const h of historico) if (!saidaDe.has(h.de)) saidaDe.set(h.de, h);

  /**
   * O que cada etapa entregou, comparada com a anterior.
   *
   * O snapshot sozinho não responde a pergunta que interessa: o card mostrava
   * a mesma legenda em três etapas seguidas e parecia que nada acontecia. O
   * que diz o trabalho feito é a DIFERENÇA — a legenda que não existia e
   * passou a existir, a arte que apareceu, o texto que foi reescrito. É isso
   * que vira a etiqueta de cada passo da linha do tempo.
   */
  const novidadesEntre = (antes: PassoHistorico | null, agora: PassoHistorico): string[] => {
    const fora: string[] = [];
    const legendaAntes = (antes?.legenda ?? "").trim();
    const legendaAgora = (agora.legenda ?? "").trim();
    if (legendaAgora && !legendaAntes) fora.push("legenda escrita");
    else if (legendaAgora && legendaAgora !== legendaAntes) fora.push("legenda reescrita");
    const arteAntes = antes?.imagem ?? null;
    const arteAgora = agora.imagem ?? null;
    if (arteAgora && !arteAntes) fora.push("arte gerada");
    else if (arteAgora && arteAgora !== arteAntes) fora.push("arte trocada");
    const assuntoAgora = (agora.assunto ?? "").trim();
    if (assuntoAgora && assuntoAgora !== (antes?.assunto ?? "").trim()) fora.push("assunto definido");
    return fora;
  };

  const anteriores = emRascunho
    ? etapasAnteriores(etapa).map((e) => {
        const saida = saidaDe.get(e);
        // o passo imediatamente anterior a este, na ordem em que aconteceram
        const i = saida ? historico.indexOf(saida) : -1;
        const antes = i > 0 ? historico[i - 1] : null;
        return {
          check: checarEtapa(e, dados),
          quem: saida?.quem ?? null,
          quando: saida?.quando ?? null,
          motivo: saida?.motivo ?? null,
          resultado: saida
            ? {
                legenda: saida.legenda ?? null,
                imagem: saida.imagem ?? null,
                novidades: novidadesEntre(antes, saida),
                // passagem gravada antes da 0024: dizer que não há registro é
                // diferente de dizer que a etapa não produziu nada
                semRegistro:
                  saida.legenda === null && saida.imagem === null && saida.assunto === null,
              }
            : null,
        };
      })
    : [];

  // Só mostra o job se ele for DESTA etapa: um job de Redação que ficou para
  // trás não diz nada sobre um card que já está em Design.
  const jobDaEtapa =
    job && job.etapa === etapa
      ? {
          agente: job.agente,
          tarefa: TAREFA_DA_ETAPA[etapa] ?? "trabalhando",
          estado: job.estado,
          erro: job.erro,
        }
      : null;

  return { job: jobDaEtapa, checklist: checarEtapa(etapa, dados), anteriores };
}

/**
 * Uma linha que diga do que se trata, custe o que custar.
 *
 * O assunto do analista manda. Sem ele, a primeira frase com conteúdo da
 * legenda — `split("
")[0]` sozinho devolvia string vazia quando a legenda
 * começava com quebra ou espaço, e era por isso que alguns cards apareciam
 * com um vão em branco no lugar do título.
 */
function resumoDe(assunto: string | null | undefined, legenda: string): { resumo: string; temAssunto: boolean } {
  const a = (assunto ?? "").trim();
  if (a) return { resumo: a, temAssunto: true };
  const limpa = (legenda ?? "").replace(/\s+/g, " ").trim();
  if (!limpa) return { resumo: "(sem texto ainda)", temAssunto: false };
  const fim = limpa.search(/[.!?](\s|$)/);
  const frase = fim > 20 ? limpa.slice(0, fim + 1) : limpa;
  return { resumo: frase.length > 120 ? `${frase.slice(0, 117)}…` : frase, temAssunto: false };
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
  // o seletor do cabeçalho guarda a marca num cookie; ?marca= ainda vale para
  // quem chegar por um link antigo
  const marcaDoCookie = await getMarcaAtivaSlug();
  const trilhaSel = trilhaValida(trilhaParam);
  const depSel = depValido(depParam);
  const agora = new Date();
  const [posts, marcas, ciclo, avulsos, settings, gestor] = await Promise.all([
    listPosts(),
    listAllBrands(),
    getCiclo(),
    ciclosAvulsosRecentes(agora),
    getSettings(),
    gestorDaCasa(),
  ]);
  // Em que posto ele está: desligado, consultor (analisa e recomenda) ou
  // automático (decide sozinho quando o tempo DO CARD acaba, na varredura de
  // 15 min do cron).
  const modo = modoDoGestor(settings);
  /**
   * O rosto do gestor, nos dois humores.
   *
   * Com foto de verdade, é a mesma imagem nos dois: o que muda é o cinza, que
   * o CSS aplica. Sem foto, o bonequinho gerado do NOME dele (não da palavra
   * "gestor"), sorrindo ou emburrado — e os dois vão juntos para a tela,
   * porque o controle troca o humor no clique e buscar a segunda imagem faria
   * o retrato piscar.
   */
  const retrato: RetratoDoGestor | null = gestor
    ? (() => {
        const gerado = retratoDoGestor(gestor.nome);
        return {
          nome: gestor.nome,
          titulo: gestor.titulo,
          trabalhando: gestor.fotoGerada ? gerado.feliz : gestor.foto,
          parado: gestor.fotoGerada ? gerado.triste : gestor.foto,
          temFoto: !gestor.fotoGerada,
          id: gestor.id,
        };
      })()
    : null;
  // o relógio que vale agora: avulso em andamento ganha do horário agendado
  const resolucao = resolverCiclo(ciclo, avulsos, agora);
  const janela = resolucao?.janela ?? null;
  const limiteEtapa = janela ? marcosDaJanela(ciclo, janela) : null;
  const avulsoEmCurso = avulsos.find((c) => agora >= c.inicio && agora <= c.fim) ?? null;
  const ativas = marcas.filter((m) => m.ativo);
  const marcaSel = ativas.find((m) => m.slug === (marca ?? marcaDoCookie)) ?? null;
  const porId = new Map(marcas.map((m) => [m.id, m]));
  // o pilar Portfólio guarda o slug do produto apresentado; aqui ele vira nome
  const porSlug = new Map(marcas.map((m) => [m.slug, m]));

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

  // Duas consultas para o quadro inteiro, não uma por card: o estado real do
  // agente e por onde cada card já passou.
  const ids = ordenados.map((p) => p.id);
  const [jobs, historicos, pareceres] = await Promise.all([
    jobsDosCards(ids),
    historicoDosCards(ids),
    // os pareceres em aberto do quadro inteiro, numa consulta: um por card
    // seria uma ida ao banco por cartão desenhado
    pareceresDosCards(ids),
  ]);

  for (const p of ordenados as (Post & {
    etapa?: string;
    etapa_motivo?: string | null;
    trilha?: string;
    etapa_desde?: string | null;
    pilar?: string | null;
    produto_slug?: string | null;
  })[]) {
    const coluna = colunaDe(p.status, p.etapa);
    const marcaDoPost = porId.get(p.brand_id);
    const emRascunho = p.status === "draft";
    const etapa = (p.etapa ?? "entrada") as Etapa;
    const trilha = (trilhaValida(p.trilha) ?? "organico") as Trilha;
    // o relógio é o do ciclo do dia, igual para todos. Só corre enquanto a
    // demanda está em produção: depois de aprovada quem manda é o agendamento
    // O prazo é DO CARD: conta da chegada dele na etapa, não do relógio do
    // dia. Um post que entrou na redação às 08:19 tem os mesmos 10 minutos que
    // o que entrou às 08:00, em vez de nascer atrasado.
    const prazo = emRascunho ? prazoDoCard(etapa, p.etapa_desde, ciclo, agora) : null;
    const card: CardWorkflow = {
      id: p.id,
      marca: marcaDoPost ? { nome: marcaDoPost.nome, cor: marcaDoPost.cor_principal } : null,
      arte: p.media?.[0] ?? null,
      data: coluna === "agendado" && p.scheduled_at ? p.scheduled_at : p.updated_at,
      etapa,
      trilha,
      // de qual pilar o post nasceu, e qual produto ele apresenta quando o
      // pilar é o Portfólio: sem isso o quadro não deixa conferir a mistura
      pilar: p.pilar
        ? {
            chave: p.pilar,
            nome: nomeDoPilar(p.pilar),
            produto: p.produto_slug ? (porSlug.get(p.produto_slug)?.nome ?? p.produto_slug) : null,
          }
        : null,
      quem: emRascunho ? quemFaz(etapa, trilha) : "Publicação",
      motivo: emRascunho ? (p.etapa_motivo ?? null) : null,
      erro: p.erro ?? null,
      falhou: p.status === "failed",
      acoes: emRascunho ? acoesDaEtapa(etapa) : [],
      prazo,
      esperaHumano: emRascunho && esperaHumano(etapa),
      prazoHora: prazo ? horaLocal(prazo.limiteISO, ciclo.timezone) : "",
      ...resumoDe(p.assunto, p.legenda),
      legenda: p.legenda ?? "",
      imagemPrompt: p.imagem_prompt ?? null,
      analista: p.analista ?? null,
      modoGestor: modo,
      gestorNome: gestor?.nome ?? null,
      // só o parecer da etapa ATUAL: um parecer escrito sobre a Redação não
      // diz nada sobre um card que já está no Design, e aceitá-lo faria o
      // gestor agir sobre material que ele não leu
      parecer: (() => {
        const pa = pareceres.get(p.id);
        if (!pa || pa.etapa !== etapa) return null;
        return {
          id: pa.id,
          acao: pa.acao,
          texto: pa.parecer,
          risco: pa.risco,
          confianca: pa.confianca,
          autor: pa.autor,
          quando: pa.created_at,
        };
      })(),
      justificativa: p.justificativa ?? null,
      fonte: p.fonte_label || p.fonte_url ? { label: p.fonte_label, url: p.fonte_url } : null,
      aprovacao: p.aprovado_por && p.aprovado_em
        ? { por: p.aprovado_por, quando: p.aprovado_em, tipo: p.aprovacao_tipo ?? null }
        : null,
      ...andamentoDo(p, etapa, emRascunho, jobs.get(p.id), historicos.get(p.id) ?? []),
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
  // quantos pareceres estão de pé esperando alguém julgar: é o número que faz
  // o modo consultor render, porque parecer que ninguém lê é trabalho jogado
  const pareceresAbertos = [...porColuna.values()].flat().filter((c) => c.parecer).length;
  const aguardandoGerente = [...porColuna.values()].flat().filter((c) => c.esperaHumano).length;

  const btnGhostW =
    "inline-flex min-h-10 w-48 items-center justify-center gap-2 rounded-lg border border-line px-3.5 text-sm text-dim transition-colors hover:border-line2 hover:text-ink";
  const btnPrimW =
    "inline-flex min-h-10 w-48 items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-canvas transition-opacity hover:opacity-90";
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
          {/* A chave do gestor fica aqui, e não só em /config: o engarrafamento
              se vê neste quadro, e quem vê deve poder soltá-lo onde está. */}
          <GestorChave
            modo={modo}
            retrato={retrato}
            aguardando={atrasados}
            pareceres={pareceresAbertos}
          />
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
        {/* a escolha de marca mora no seletor do cabeçalho, que vale no painel
            inteiro; repetir a lista aqui era um segundo controle para o mesmo
            estado, e os dois discordavam quando um era usado e o outro não. */}
        <nav aria-label="Filtrar por trilha" className="flex flex-wrap gap-1.5">
          <Link href={url(marcaSel?.slug ?? null, null)} aria-current={trilhaSel ? undefined : "page"} className={`inline-flex w-36 justify-center rounded-full border border-line bg-panel px-3 py-1 text-xs ${trilhaSel ? "text-dim hover:text-ink" : "font-semibold text-ink"}`}>
            Todas as trilhas
          </Link>
          {TRILHAS.map((t) => (
            <Link
              key={t}
              href={url(marcaSel?.slug ?? null, t)}
              aria-current={trilhaSel === t ? "page" : undefined}
              className={`inline-flex w-36 justify-center rounded-full border border-line bg-panel px-3 py-1 text-xs ${trilhaSel === t ? "font-semibold text-ink" : "text-dim hover:text-ink"}`}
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
      <nav aria-label="Departamentos" className="flex flex-wrap items-stretch overflow-hidden rounded-xl border border-line bg-panel">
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
              className={`inline-flex items-center gap-2 border-r border-line px-4 py-2.5 text-sm transition-colors last:border-r-0 ${
                ativo ? "bg-panel2 font-semibold text-ink" : "text-dim hover:bg-panel2/60 hover:text-ink"
              }`}
            >
              {/* a mesma cor que marca as raias daquele time, para a aba e o
                  quadro falarem a mesma língua */}
              {key && (
                <span
                  aria-hidden
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: COR_DEPARTAMENTO[key] }}
                />
              )}
              {d.label}
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${ativo ? "bg-ink text-canvas" : "bg-panel2 text-dim"}`}>
                {n}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Como ler o quadro. Duas acoes diferentes se pareciam no card e ninguem
          sabia qual era qual: concluir é trabalho feito, aprovar é decisão. */}
      <p className="text-xs leading-relaxed text-faint">
        O card anda da esquerda para a direita, na ordem numerada.{" "}
        <span className="text-dim">Concluir</span> diz que a etapa foi feita e empurra para a próxima, que pode
        estar em outro departamento. <span className="text-dim">Aprovar</span> e{" "}
        <span className="text-dim">Devolver</span> só aparecem nas duas etapas de decisão: aprovar segue adiante
        e carimba quem aprovou; devolver volta o card a quem fez, com o motivo escrito.
      </p>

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

            {/* Colunas com limite (template P02, opção 1): grade que cabe na tela, lida da esquerda para a direita e de cima para baixo; sem rolagem interna nem rolagem lateral */}
            <div className="grid gap-4 pb-1 sm:grid-cols-2 xl:grid-cols-3">
              <div className="contents">
                {colunasVisiveis.map((col, iCol) => {
                  const lista = porColuna.get(col.key) ?? [];
                  const atrasadosNaColuna = lista.filter((c) => c.prazo?.estado === "estourado").length;
                  // a que time esta raia pertence: a cor vale sempre, o nome
                  // escrito só na visão "Todos", onde as nove raias se misturam
                  const depDaCol = DEPARTAMENTO_DA_COLUNA[col.key];
                  const corDep = COR_DEPARTAMENTO[depDaCol];
                  const nomeDep = DEPARTAMENTOS.find((d) => d.key === depDaCol)?.label ?? "";
                  return (
                    <Fragment key={col.key}>
                    <section
                      aria-label={`${col.label} · ${nomeDep}`}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel"
                    >
                      {/* a tarja do time, no topo da raia: de longe, as duas
                          raias de Pauta viram um bloco só, e a Redação ao lado
                          deixa de parecer parte do mesmo grupo */}
                      <div aria-hidden className="h-1 w-full shrink-0" style={{ background: corDep }} />
                      <header className="sticky top-16 z-10 border-b border-line bg-panel px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                          {col.passo && (
                            <span
                              aria-hidden
                              title={`Passo ${col.passo} do fluxo`}
                              className="grid h-5 shrink-0 place-items-center rounded-md bg-panel2 px-1.5 text-[11px] font-bold tabular-nums text-dim"
                            >
                              {col.passo}
                            </span>
                          )}
                          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: corDep }} />
                          <span className="truncate text-sm font-semibold text-ink">{col.label}</span>
                          <span className="ml-auto rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] font-medium text-dim">
                            {lista.length}
                          </span>
                        </div>
                        {!dep && (
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: corDep }}>
                            {nomeDep}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] leading-snug text-faint">{col.desc}</p>
                        {atrasadosNaColuna > 0 && (
                          <div className="mt-1 text-[11px] text-bad">{atrasadosNaColuna} fora do prazo</div>
                        )}
                      </header>

                      <ul className="flex flex-1 flex-col gap-3 p-3">
                        {lista.length === 0 && (
                          <li className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-xs text-faint">
                            nenhuma demanda aqui
                          </li>
                        )}
                        {/* Colunas com limite (template P02, opção 1): 2 cartões por coluna; o resto fica em Posts */}
                        {lista.slice(0, 2).map((card) => (
                          <WorkflowCard key={card.id} card={card} />
                        ))}
                        {lista.length > 2 && (
                          <li className="px-1 pt-1 text-center text-xs">
                            <Link href="/posts" className="text-info hover:underline">
                              ver todos ({lista.length}) em Posts
                            </Link>
                          </li>
                        )}
                      </ul>
                    </section>
                    </Fragment>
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
