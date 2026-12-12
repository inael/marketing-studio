"use client";

import { useEffect, useState, useTransition } from "react";
import { Regressivo } from "@/components/relogio-ciclo";
import {
  aceitarParecerAction,
  conferirCenaAction,
  escreverRoteiroAction,
  gerarQuadroAction,
  moverEtapaAction,
  pedirParecerAction,
  recusarParecerAction,
} from "@/app/(app)/workflow/actions";
import { fmtDate } from "@/lib/ui";
import type { AcaoEtapa } from "@/server/workflow";
import type { EstadoPrazo, PrazoCiclo } from "@/server/ciclo";
import type { EtapaCheck } from "@/server/checklist";
import { AGENTE_DA_ETAPA, type Etapa } from "@/server/etapas";
import type { ModoGestor } from "@/server/gestor-modo";
import type { Formato } from "@/server/formatos";

export type CardWorkflow = {
  id: string;
  marca: { nome: string; cor: string } | null;
  arte: string | null;
  data: string;
  etapa: Etapa;
  trilha: string;
  /** feed (imagem, carrossel) ou stories (reel, story) */
  formato: Formato;
  tipo: string;
  /**
   * As cenas deste card, quando ele é de stories.
   *
   * É o que faz o card de vídeo ser um card especial: o storyboard mora nele,
   * em vez de numa tela avulsa que não sabia a que post pertencia. Vazio em
   * card de feed.
   */
  cenas: {
    id: string;
    ordem: number;
    titulo: string;
    cena: string;
    narracao: string;
    movimento: string;
    frame: string | null;
    video: string | null;
    segundos: number | null;
    aceita: boolean;
  }[];
  resumoCenas: { total: number; comFrame: number; comVideo: number; aceitas: number; segundos: number } | null;
  /**
   * De qual pilar de conteúdo nasceu esta pauta.
   *
   * O esqueleto da marca reparte as vagas do ciclo entre Serviço, Prova,
   * Bastidor, Notícia, Concorrente e Portfólio, mas o card não dizia de qual
   * deles tinha saído — então não dava para conferir no quadro se a mistura
   * prometida estava mesmo acontecendo, nem para entender por que aquele
   * assunto apareceu. Quando o pilar é o Portfólio, o produto apresentado
   * também vem junto: é a informação que diz de qual produto da casa o post
   * vai falar.
   */
  pilar: { chave: string; nome: string; produto: string | null } | null;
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
  /** em que posto o gestor por IA está: desligado, consultor ou automático */
  modoGestor: ModoGestor;
  /** o nome de quem assina os pareceres; null se não há gestor no time */
  gestorNome: string | null;
  /**
   * O parecer em aberto deste card, escrito pelo gestor no modo consultor.
   *
   * É o ponto do modo consultor: a máquina analisa e diz o que faria, e a
   * decisão continua sendo de quem lê. Sem este bloco o modo consultor seria
   * um trabalho invisível — o gestor opinando num banco de dados que ninguém
   * abre.
   */
  parecer: {
    id: string;
    /** o que ele faria, já no vocabulário dos botões do card */
    acao: "aprovar" | "avancar" | "devolver" | "esperar";
    texto: string;
    risco: string | null;
    confianca: number | null;
    autor: string;
    quando: string;
  } | null;
  /** a defesa: por que este assunto, para esta marca, agora */
  justificativa: string | null;
  /** de onde veio o sinal que originou a pauta */
  fonte: { label: string | null; url: string | null } | null;
  aprovacao: { por: string; quando: string; tipo: string | null } | null;
  /**
   * O que o agente desta etapa está fazendo, lido da fila.
   *
   * null quer dizer que não há agente nesta etapa (revisão e aprovação são de
   * gente) ou que nenhum job foi criado. Nos dois casos a tela diz isso com
   * todas as letras, em vez de girar uma roda por cima de nada.
   */
  job: {
    agente: string;
    tarefa: string;
    estado: "pendente" | "rodando" | "feito" | "falhou";
    erro: string | null;
  } | null;
  /** o que esta etapa precisa ter pronto, e o que já tem */
  checklist: EtapaCheck;
  /** o mesmo checklist das etapas já vencidas, com quem as passou adiante */
  anteriores: {
    check: EtapaCheck;
    quem: string | null;
    quando: string | null;
    motivo: string | null;
    /**
     * O que esta etapa entregou: a legenda e a arte como estavam quando o
     * card saiu dela, e em uma linha o que mudou em relação à etapa anterior.
     * null quer dizer que o card nunca saiu desta etapa.
     */
    resultado: {
      legenda: string | null;
      imagem: string | null;
      novidades: string[];
      semRegistro: boolean;
    } | null;
  }[];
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
/**
 * Para onde cada botão leva, na língua do formato.
 *
 * Dois mapas e não um: num reel, devolver da aprovação do meio manda o card de
 * volta ao Storyboard, não à Redação — e "Enviar para Redação" num card de
 * vídeo seria uma instrução falsa. Os rótulos são o que a pessoa lê antes de
 * clicar, então eles têm de dizer o destino real.
 */
const DESTINO_DEVOLVER: Record<Formato, Record<string, string>> = {
  feed: {
    adaptacao: "Entrada",
    redacao: "Adaptação",
    revisao_copy: "Redação",
    aprovacao_copy: "Redação",
    design: "Redação",
    revisao_arte: "Design",
    aprovacao_arte: "Design",
  },
  stories: {
    adaptacao: "Entrada",
    roteiro: "Adaptação",
    storyboard: "Roteiro",
    aprovacao_copy: "Storyboard",
    design: "Storyboard",
    revisao_arte: "Geração das cenas",
    aprovacao_arte: "Geração das cenas",
  },
};

const DESTINO_AVANCAR: Record<Formato, Record<string, { etapa: string; dep: string }>> = {
  feed: {
    entrada: { etapa: "Adaptação", dep: "Pauta" },
    adaptacao: { etapa: "Redação", dep: "Criação" },
    redacao: { etapa: "Revisão de marca", dep: "Supervisão" },
    revisao_copy: { etapa: "Aprovação", dep: "Supervisão" },
    design: { etapa: "Revisão da arte", dep: "Supervisão" },
    revisao_arte: { etapa: "Aprovação", dep: "Supervisão" },
  },
  stories: {
    entrada: { etapa: "Adaptação", dep: "Pauta" },
    adaptacao: { etapa: "Roteiro", dep: "Criação" },
    roteiro: { etapa: "Storyboard", dep: "Criação" },
    storyboard: { etapa: "Aprovação do roteiro", dep: "Supervisão" },
    design: { etapa: "Revisão do vídeo", dep: "Supervisão" },
    revisao_arte: { etapa: "Aprovação do vídeo", dep: "Supervisão" },
  },
};

const ESTADO_CURTO: Record<Formato, Record<string, string>> = {
  feed: {
    revisao_copy: "Copy em revisão de marca",
    aprovacao_copy: "Copy aguardando supervisor",
    revisao_arte: "Arte em revisão de marca",
    aprovacao_arte: "Arte aguardando supervisor",
  },
  stories: {
    aprovacao_copy: "Roteiro aguardando supervisor",
    revisao_arte: "Vídeo em revisão",
    aprovacao_arte: "Vídeo aguardando supervisor",
  },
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

  // os rótulos de destino na língua do formato: num reel, devolver da
  // aprovação manda o card ao Storyboard, não à Redação
  const avancarPara = DESTINO_AVANCAR[card.formato][card.etapa];
  const devolverPara = DESTINO_DEVOLVER[card.formato][card.etapa];
  const estadoCurto = ESTADO_CURTO[card.formato][card.etapa];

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

      {/* A faixa de andamento fica sempre visível, fechada ou aberta: a
          pergunta "isso está andando ou travou?" é a primeira que alguém faz
          ao olhar o quadro, e não deve exigir um clique para ser respondida. */}
      <Andamento job={card.job} check={card.checklist} etapa={card.etapa} />

      {/* O card de stories é especial: o storyboard mora nele, no alto, porque
          num card de vídeo o roteiro É o conteúdo. Fica antes do parecer e dos
          botões: não se decide sobre um reel sem ver as cenas. */}
      {card.formato === "stories" && (
        <Storyboard
          postId={card.id}
          cenas={card.cenas}
          resumo={card.resumoCenas}
          etapa={card.etapa}
          tipo={card.tipo}
        />
      )}

      {/* O parecer vem antes dos botões de ação, e não no detalhe escondido:
          é uma opinião que existe para ser lida ANTES de decidir. Enterrada
          atrás de "ver detalhes" ela chegaria depois do clique. */}
      {card.modoGestor === "consultor" && (
        <ParecerDoGestor
          parecer={card.parecer}
          postId={card.id}
          gestorNome={card.gestorNome}
          temAcao={card.acoes.length > 0}
        />
      )}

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
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Por onde passou</p>
            <div className="mt-1">
              <Historico anteriores={card.anteriores} />
            </div>
          </div>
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
        {/* O pilar fica ao lado da marca e da trilha porque é da mesma
            natureza: não é estado nem prazo, é o que este post é. Sem ele o
            quadro não deixava conferir a mistura que o esqueleto promete. */}
        {card.pilar && (
          <span
            title={`Pilar de conteúdo: ${card.pilar.nome}`}
            className="inline-flex items-center gap-1 rounded-md border border-info/40 bg-info/10 px-2 py-1 text-[11px] text-info"
          >
            {card.pilar.nome}
            {card.pilar.produto && <span className="text-info/70">· {card.pilar.produto}</span>}
          </span>
        )}
        {estadoCurto && (
          <span className="rounded-md bg-warn/15 px-2 py-1 text-[11px] text-warn">{estadoCurto}</span>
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
            card.modoGestor === "off"
              ? "border-line bg-panel2 text-faint"
              : "border-info/40 bg-info/10 text-info"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3 w-3 shrink-0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {card.modoGestor === "auto" ? (
            <>
              {card.gestorNome ?? "O gestor por IA"} assume em{" "}
              <Regressivo
                alvoISO={card.prazo.limiteISO}
                rotuloFixo={`${Math.round(card.prazo.fatiaMin)} min`}
                sufixoAtraso="além do tempo, decide na próxima varredura"
                className="font-semibold tabular-nums"
              />
            </>
          ) : card.modoGestor === "consultor" ? (
            <>
              {card.gestorNome ?? "O gestor"} analisa em{" "}
              <Regressivo
                alvoISO={card.prazo.limiteISO}
                rotuloFixo={`${Math.round(card.prazo.fatiaMin)} min`}
                sufixoAtraso="além do tempo, o parecer sai na próxima varredura"
                className="font-semibold tabular-nums"
              />
              , e você decide
            </>
          ) : (
            <>Gestor por IA desligado: o card espera uma pessoa decidir</>
          )}
        </p>
      )}

      {/* A defesa é o que o gerente lê para aprovar ou devolver. Sem ela o card
          era uma foto e um prazo, e a decisão virava chute. */}
      {card.justificativa && (
        <div className="mt-2.5 rounded-md border-l border-line2 bg-panel2/60 py-1.5 pl-2.5 pr-2">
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
                avancarPara
                  ? `Marca esta etapa como feita e manda o card para ${avancarPara.etapa}, no departamento ${avancarPara.dep}.`
                  : "Avança o card para a próxima etapa"
              }
              className={`${btn} w-full gap-1.5 border border-line text-dim hover:border-line2 hover:text-ink`}
            >
              <span>Aprovar</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span className="truncate">
                {avancarPara?.etapa ?? "próxima etapa"}
                {avancarPara && (
                  <span className="text-faint"> ({avancarPara.dep})</span>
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
                  title={`Volta o card para ${devolverPara ?? "a etapa anterior"}, com o motivo, para quem fez corrigir.`}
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
                <span className="font-medium text-ink">{devolverPara ?? "a etapa anterior"}</span> e é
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

/**
 * O storyboard do card: a fita de cenas, com o quadro de cada uma.
 *
 * Por que isto está dentro do card e não numa tela separada: um storyboard é
 * sobre UMA peça. Na tela avulsa ele não pertencia a post nenhum, então não
 * havia como aprovar o roteiro antes de gastar vídeo nem devolver "a cena 3
 * não é isso" — só refazer o trabalho inteiro de fora.
 *
 * A fita é horizontal e rola, como se lê um storyboard de verdade: a ordem das
 * cenas é a informação principal, e uma lista vertical de cartões empilhados
 * esconde justamente a sequência.
 *
 * Gerar quadro é imagem, não vídeo. Essa é a economia inteira do storyboard:
 * descobrir que a sequência não fecha custa seis imagens, não seis vídeos.
 */
function Storyboard({
  postId,
  cenas,
  resumo,
  etapa,
  tipo,
}: {
  postId: string;
  cenas: CardWorkflow["cenas"];
  resumo: CardWorkflow["resumoCenas"];
  etapa: Etapa;
  tipo: string;
}) {
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [fazendo, setFazendo] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);

  const total = resumo?.total ?? 0;
  const segundosPadrao = tipo === "story" ? 15 : 30;

  function roteirizar() {
    setErro(null);
    setFazendo("roteiro");
    startTransition(async () => {
      const r = await escreverRoteiroAction(postId, segundosPadrao);
      if (!r.ok) setErro(r.error ?? "não deu para escrever o roteiro");
      setFazendo(null);
    });
  }

  if (total === 0) {
    return (
      <div className="mt-2 rounded-md border border-dashed border-line px-2.5 py-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Storyboard</p>
        <p className="mt-0.5 text-[11px] leading-snug text-faint">
          este card ainda não tem roteiro. O vídeo começa aqui: a ideia vira cenas, cada cena vira
          um quadro, e só depois os quadros viram vídeo.
        </p>
        <button
          type="button"
          disabled={pendente}
          onClick={roteirizar}
          className={`${btn} mt-2 w-full bg-ink text-canvas`}
        >
          {fazendo === "roteiro" ? "escrevendo o roteiro…" : `Escrever roteiro (~${segundosPadrao}s)`}
        </button>
        {erro && (
          <p role="alert" className="mt-1.5 text-[11px] text-bad">
            {erro}
          </p>
        )}
      </div>
    );
  }

  const faltaQuadro = total - (resumo?.comFrame ?? 0);
  const faltaConferir = total - (resumo?.aceitas ?? 0);

  return (
    <div className="mt-2 rounded-md border border-line bg-panel2/60 px-2.5 py-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Storyboard</p>
        <span className="text-[10px] text-faint">
          {total} {total === 1 ? "cena" : "cenas"}
          {resumo?.segundos ? ` · ~${resumo.segundos}s` : ""}
        </span>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          className="ml-auto text-[10px] text-faint transition-colors hover:text-dim"
        >
          {aberto ? "esconder o texto" : "ver o texto"}
        </button>
      </div>

      {/* a fita, na ordem das cenas */}
      <ol className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
        {cenas.map((c) => (
          <li key={c.id} className="w-[4.5rem] shrink-0">
            <div
              className={`relative aspect-[9/16] overflow-hidden rounded border bg-panel ${
                c.aceita ? "border-ok" : c.frame ? "border-line2" : "border-dashed border-line"
              }`}
            >
              {c.frame ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.frame} alt={c.titulo || `cena ${c.ordem}`} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 grid place-items-center px-1 text-center text-[9px] leading-tight text-faint">
                  sem quadro
                </span>
              )}
              <span className="absolute left-0.5 top-0.5 grid h-3.5 w-3.5 place-items-center rounded bg-canvas/85 text-[9px] font-bold tabular-nums text-ink">
                {c.ordem}
              </span>
              {c.video && (
                <span
                  title="esta cena já tem vídeo"
                  className="absolute right-0.5 top-0.5 grid h-3.5 w-3.5 place-items-center rounded bg-ok text-[8px] font-bold text-canvas"
                >
                  ▶
                </span>
              )}
            </div>
            <div className="mt-1 flex gap-1">
              <button
                type="button"
                disabled={pendente}
                title={c.frame ? "Gerar outro quadro para esta cena" : "Gerar o quadro desta cena"}
                onClick={() => {
                  setErro(null);
                  setFazendo(c.id);
                  startTransition(async () => {
                    const r = await gerarQuadroAction(c.id);
                    if (!r.ok) setErro(r.error ?? "não deu para gerar o quadro");
                    setFazendo(null);
                  });
                }}
                className="min-h-6 flex-1 rounded border border-line text-[9px] text-dim transition-colors hover:text-ink disabled:opacity-50"
              >
                {fazendo === c.id ? "…" : c.frame ? "refazer" : "gerar"}
              </button>
              {c.frame && (
                <button
                  type="button"
                  disabled={pendente}
                  aria-pressed={c.aceita}
                  title={c.aceita ? "Desmarcar: este quadro não está bom" : "Marcar este quadro como bom"}
                  onClick={() => {
                    setErro(null);
                    startTransition(async () => {
                      const r = await conferirCenaAction(c.id, !c.aceita);
                      if (!r.ok) setErro(r.error ?? "não deu para marcar");
                    });
                  }}
                  className={`min-h-6 w-6 rounded border text-[9px] transition-colors disabled:opacity-50 ${
                    c.aceita ? "border-ok bg-ok/20 text-ok" : "border-line text-faint hover:text-ink"
                  }`}
                >
                  ✓
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>

      {aberto && (
        <ol className="mt-1.5 space-y-1.5 border-t border-line pt-1.5">
          {cenas.map((c) => (
            <li key={c.id} className="text-[10px] leading-snug">
              <span className="font-semibold text-dim">
                {c.ordem}. {c.titulo || "(sem título)"}
                {c.segundos ? <span className="font-normal text-faint"> · {c.segundos}s</span> : null}
              </span>
              {c.narracao && <p className="text-dim">fala: {c.narracao}</p>}
              <p className="text-faint">vê-se: {c.cena}</p>
              {c.movimento && <p className="text-faint">câmera: {c.movimento}</p>}
            </li>
          ))}
        </ol>
      )}

      {/* o que falta, dito em números: é o que o checklist cobra nesta etapa */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
        {faltaQuadro > 0 && (
          <span className="text-warn">
            {faltaQuadro} {faltaQuadro === 1 ? "cena sem quadro" : "cenas sem quadro"}
          </span>
        )}
        {faltaQuadro === 0 && faltaConferir > 0 && (
          <span className="text-warn">
            {faltaConferir} {faltaConferir === 1 ? "quadro a conferir" : "quadros a conferir"}
          </span>
        )}
        {faltaQuadro === 0 && faltaConferir === 0 && (
          <span className="text-ok">storyboard fechado</span>
        )}
        {/* reescrever só antes da aprovação: depois dela, o roteiro foi
            autorizado e trocá-lo por baixo faria o selo mentir */}
        {(etapa === "roteiro" || etapa === "storyboard") && (
          <button
            type="button"
            disabled={pendente}
            onClick={roteirizar}
            title="Escreve outro roteiro. Os quadros já gerados são descartados, porque ilustravam o texto antigo."
            className="ml-auto text-faint underline transition-colors hover:text-dim disabled:opacity-50"
          >
            {fazendo === "roteiro" ? "reescrevendo…" : "reescrever o roteiro"}
          </button>
        )}
      </div>

      {erro && (
        <p role="alert" className="mt-1.5 text-[11px] text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}

/** o verbo da recomendação, como a pessoa vai ler no botão */
const VERBO_PARECER: Record<string, string> = {
  aprovar: "aprovar e seguir",
  avancar: "concluir e seguir",
  devolver: "devolver para refazer",
  esperar: "não decidir ainda",
};

/**
 * O parecer do gestor sobre este card, e as duas respostas possíveis.
 *
 * O modo consultor só existe de verdade aqui. No banco, um parecer é uma linha
 * que ninguém abre; o que o torna útil é aparecer encostado no card, com o nome
 * de quem assinou, o que ele faria e o que ele teme — e dois botões que
 * transformam a leitura em decisão sem obrigar a pessoa a traduzir a opinião
 * em clique.
 *
 * Aceitar executa a recomendação pelo mesmo caminho dos botões de baixo.
 * Recusar pede (sem exigir) o motivo: é a única forma de descobrir depois se o
 * gestor erra sempre no mesmo ponto. Exigir o motivo faria a pessoa fechar o
 * card em vez de recusar, e o parecer ficaria em aberto para sempre.
 *
 * Quando ainda não há parecer, o botão pede um na hora: o cron só escreve
 * depois do prazo estourar, e quem está olhando o card agora não deveria ter
 * de esperar o atraso para ouvir uma segunda opinião.
 */
function ParecerDoGestor({
  parecer,
  postId,
  gestorNome,
  temAcao,
}: {
  parecer: CardWorkflow["parecer"];
  postId: string;
  gestorNome: string | null;
  /** false nas colunas em que o card não tem mais ação possível (já publicado) */
  temAcao: boolean;
}) {
  const [pendente, startTransition] = useTransition();
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  if (!parecer) {
    if (!temAcao || !gestorNome) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-dashed border-line px-2.5 py-2">
        <p className="min-w-0 flex-1 text-[11px] text-faint">{gestorNome} ainda não analisou este card</p>
        <button
          type="button"
          disabled={pendente}
          onClick={() => {
            setErro(null);
            startTransition(async () => {
              const r = await pedirParecerAction(postId);
              if (!r.ok) setErro(r.error ?? "não deu para pedir o parecer");
            });
          }}
          className={`${btn} shrink-0 border border-line text-dim hover:border-line2 hover:text-ink`}
        >
          {pendente ? "analisando…" : "Pedir parecer"}
        </button>
        {erro && (
          <p role="alert" className="w-full text-[11px] text-bad">
            {erro}
          </p>
        )}
      </div>
    );
  }

  const devolucao = parecer.acao === "devolver";
  const semAcao = parecer.acao === "esperar";

  return (
    <div
      className={`mt-2 rounded-md border px-2.5 py-2 ${
        devolucao ? "border-warn/40 bg-warn/5" : "border-info/40 bg-info/5"
      }`}
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
          Parecer de {parecer.autor}
        </p>
        <span className="text-[10px] text-faint">{fmtDate(parecer.quando)}</span>
        {parecer.confianca !== null && (
          <span
            title="O quanto ele mesmo confia nesta leitura"
            className="ml-auto shrink-0 text-[10px] tabular-nums text-faint"
          >
            confiança {parecer.confianca}%
          </span>
        )}
      </div>

      <p className={`mt-1 text-[11px] font-semibold ${devolucao ? "text-warn" : "text-info"}`}>
        Recomenda: {VERBO_PARECER[parecer.acao] ?? parecer.acao}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-dim">{parecer.texto}</p>
      {parecer.risco && (
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          <span className="font-medium">Risco:</span> {parecer.risco}
        </p>
      )}

      {!recusando && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {semAcao ? (
            // "esperar" não tem o que aceitar: não existe clique que corresponda
            // a "ainda não sei". Dizer isso é melhor que um botão que erraria.
            <p className="col-span-2 text-[11px] text-faint">
              Ele não recomenda nenhuma ação: decida pelos botões abaixo.
            </p>
          ) : (
            <button
              type="button"
              disabled={pendente}
              onClick={() => {
                setErro(null);
                startTransition(async () => {
                  const r = await aceitarParecerAction(parecer.id);
                  if (!r.ok) setErro(r.error ?? "não deu para aceitar");
                });
              }}
              title={
                devolucao
                  ? "Devolve o card para quem fez, com este parecer como orientação."
                  : "Executa agora o que ele recomendou, igual ao botão de baixo."
              }
              className={`${btn} ${devolucao ? "bg-warn text-canvas" : "bg-ink text-canvas"}`}
            >
              Aceitar
            </button>
          )}
          <button
            type="button"
            disabled={pendente}
            onClick={() => setRecusando(true)}
            className={`${btn} border border-line text-dim hover:text-ink ${semAcao ? "col-span-2" : ""}`}
          >
            {semAcao ? "Dispensar o parecer" : "Recusar"}
          </button>
        </div>
      )}

      {recusando && (
        <div className="mt-2 space-y-2">
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            placeholder="Opcional: por que ele errou aqui? (é assim que se ajusta o gestor)"
            aria-label="Por que você está recusando este parecer"
            className="w-full rounded-md border border-line bg-panel px-2 py-1.5 text-xs text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={pendente}
              onClick={() => setRecusando(false)}
              className={`${btn} border border-line text-dim`}
            >
              Voltar
            </button>
            <button
              type="button"
              disabled={pendente}
              onClick={() => {
                setErro(null);
                startTransition(async () => {
                  const r = await recusarParecerAction(parecer.id, motivo);
                  if (!r.ok) setErro(r.error ?? "não deu para recusar");
                  else setRecusando(false);
                });
              }}
              className={`${btn} border border-line text-dim hover:border-bad/50 hover:text-bad`}
            >
              Recusar
            </button>
          </div>
        </div>
      )}

      {erro && (
        <p role="alert" className="mt-1.5 text-[11px] text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}

/** um tique verde quando feito, um círculo vazio quando não */
function Tique({ feito }: { feito: boolean }) {
  return feito ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="mt-[3px] h-3 w-3 shrink-0 text-ok" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4 4 10-10" />
    </svg>
  ) : (
    <span aria-hidden className="mt-[4px] h-2.5 w-2.5 shrink-0 rounded-full border border-line2" />
  );
}

/**
 * O que está acontecendo com este card agora.
 *
 * Três situações diferentes que antes eram um silêncio só: o agente está na
 * fila, está rodando, falhou. E a quarta, a mais comum: não há agente nenhum
 * nesta etapa e o card espera uma pessoa. Dizer qual das quatro é o ponto
 * inteiro desta faixa.
 *
 * O caso que estava errado: na Entrada, que não tem agente mas tem checklist,
 * o card anunciava "parado: nenhum agente foi acionado", como se um robô
 * tivesse falhado em aparecer. Nunca ia aparecer — ali o trabalho é de gente.
 * Só existem dois agentes no fluxo, na Redação e no Design; em toda outra
 * etapa a espera é por uma pessoa, e é isso que a faixa agora diz.
 */
function Andamento({
  job,
  check,
  etapa,
}: {
  job: CardWorkflow["job"];
  check: EtapaCheck;
  etapa: Etapa;
}) {
  const agente = AGENTE_DA_ETAPA[etapa];
  const cor =
    job?.estado === "falhou"
      ? "text-bad"
      : job?.estado === "rodando"
        ? "text-info"
        : check.pct === 100
          ? "text-ok"
          : "text-dim";

  const texto = job
    ? job.estado === "pendente"
      ? `${job.agente} recebeu o card e está na fila`
      : job.estado === "rodando"
        ? `${job.agente} está ${job.tarefa}`
        : job.estado === "falhou"
          ? `${job.agente} não conseguiu: ${job.erro ?? "sem motivo registrado"}`
          : `${job.agente} terminou`
    : !agente
      ? check.pct === 100
        ? "etapa de gente: tudo preenchido, esperando a decisão"
        : "etapa de gente: nenhum agente trabalha aqui, alguém precisa agir"
      : check.pct === 100
        ? "tudo pronto nesta etapa, esperando seguir adiante"
        : `${agente} ainda não foi acionado para este card`;

  return (
    <div className="mt-2 rounded-md border border-line bg-panel2/60 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className={`text-[11px] leading-snug ${cor}`}>
          {job?.estado === "rodando" && (
            <span
              aria-hidden
              className="mr-1.5 inline-block h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-info border-t-transparent align-[-1px]"
            />
          )}
          {texto}
        </p>
        {check.total > 0 && (
          <span className="shrink-0 text-[11px] tabular-nums text-faint">{check.pct}%</span>
        )}
      </div>
      {check.total > 0 && (
        <div
          role="progressbar"
          aria-valuenow={check.pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${check.feitos} de ${check.total} itens da etapa ${check.label}`}
          className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-line"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${
              check.pct === 100 ? "bg-ok" : "bg-info"
            }`}
            style={{ width: `${check.pct}%` }}
          />
        </div>
      )}
      {check.itens.length > 0 && (
        <ul className="mt-2 space-y-1">
          {check.itens.map((i) => (
            <li key={i.chave} className="flex items-start gap-1.5 text-[11px] leading-snug">
              <Tique feito={i.feito} />
              <span className={i.feito ? "text-dim line-through decoration-line2" : "text-ink"}>
                {i.label}
                {!i.feito && i.comoFazer && (
                  <span className="text-faint"> — {i.comoFazer}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Por onde o card já passou e, em cada parada, o que saiu dali.
 *
 * Arrastar o card de coluna em coluna não mostrava trabalho nenhum: as etapas
 * se pareciam, e a sensação era de estar só movendo uma ficha. Cada passo
 * agora traz o que aquela etapa entregou — a legenda que nasceu ali, a arte
 * que apareceu — e o rótulo do que mudou em relação à parada anterior.
 */
function Historico({ anteriores }: { anteriores: CardWorkflow["anteriores"] }) {
  if (anteriores.length === 0) {
    return <p className="text-[11px] text-faint">este card ainda não saiu da primeira etapa</p>;
  }
  return (
    <ol className="space-y-2">
      {anteriores.map((a) => (
        <li key={a.check.etapa} className="border-l border-line pl-2.5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[11px] font-semibold text-dim">{a.check.label}</span>
            {a.quando && <span className="text-[10px] text-faint">{fmtDate(a.quando)}</span>}
          </div>
          {a.quem && <p className="text-[10px] text-faint">passou adiante por {a.quem}</p>}
          {a.motivo && (
            <p className="mt-0.5 text-[10px] italic text-warn">devolvido: {a.motivo}</p>
          )}

          {/* o resultado da etapa: o que ela acrescentou, e a prova disso */}
          {a.resultado && (
            <div className="mt-1 rounded-md border border-line bg-panel2/40 p-1.5">
              {a.resultado.semRegistro ? (
                <p className="text-[10px] text-faint">
                  sem registro do conteúdo desta etapa (passagem anterior ao histórico com
                  resultado)
                </p>
              ) : (
                <>
                  {a.resultado.novidades.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {a.resultado.novidades.map((n) => (
                        <span
                          key={n}
                          className="rounded-md bg-ok/15 px-1.5 py-0.5 text-[10px] font-medium text-ok"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-faint">passou sem mudar o conteúdo</p>
                  )}
                  <div className="mt-1 flex gap-2">
                    {a.resultado.imagem && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.resultado.imagem}
                        alt=""
                        aria-hidden
                        className="h-12 w-12 shrink-0 rounded border border-line object-cover"
                      />
                    )}
                    {a.resultado.legenda && (
                      <p className="line-clamp-3 text-[10px] leading-snug text-dim">
                        {a.resultado.legenda}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
          {a.check.itens.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {a.check.itens.map((i) => (
                <li key={i.chave} className="flex items-start gap-1.5 text-[10px] leading-snug">
                  <Tique feito={i.feito} />
                  <span className={i.feito ? "text-faint" : "text-warn"}>
                    {i.label}
                    {!i.feito && " (seguiu sem isto)"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-0.5 text-[10px] text-faint">sem item a conferir nesta etapa</p>
          )}
        </li>
      ))}
    </ol>
  );
}
