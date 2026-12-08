import { marcasPublicaveis } from "./publicavel-db";
import { listAllBrands } from "./brands";
import { listTimeslots } from "./timeslots";
import { listSources } from "./sources";
import { listInfluencers } from "./influencers";
import { getAiConfig, getAiConfigReserva, getHiggsfield, getCiclo, getSettings } from "./settings";
import { ultimaAnalise } from "./mercado";

export type Passo = {
  chave: string;
  titulo: string;
  /** por que isso importa: sem o porquê o checklist vira burocracia */
  porque: string;
  feito: boolean;
  /** true = sem isso o estúdio não entrega publicação nenhuma */
  essencial: boolean;
  href: string;
  acao: string;
  /** o que está faltando, em uma linha, quando não está feito */
  detalhe?: string;
};

const lista = (n: string[], max = 3) =>
  n.length <= max ? n.join(", ") : `${n.slice(0, max).join(", ")} e mais ${n.length - max}`;

/**
 * O que ainda falta configurar, na ordem em que trava o trabalho.
 *
 * A ordem não é arbitrária: cada passo depende do anterior para fazer sentido.
 * Sem marca não há o que publicar; sem conta conectada, a publicação não sai;
 * sem IA, nada é escrito. Por isso o passo a passo é uma fila, não uma lista
 * de desejos — e só o que é essencial segura o aviso no login.
 */
export async function levantarPendencias(): Promise<{
  passos: Passo[];
  feitos: number;
  total: number;
  essenciaisPendentes: number;
}> {
  const [brands, settings, ciclo] = await Promise.all([listAllBrands(), getSettings(), getCiclo()]);
  const ativas = brands.filter((b) => b.ativo);

  // Quais marcas a trava da spec R2 está segurando, pela mesma regra que os
  // crons usam. Ler de outro lugar faria a tela discordar do que o sistema faz.
  const estado = await marcasPublicaveis();
  const travadas = ativas
    .map((b) => ({ nome: b.nome, pode: estado.get(b.id) }))
    .filter((x) => x.pode && !x.pode.ok);

  const [ia, iaReserva, hf] = await Promise.all([
    getAiConfig(settings),
    getAiConfigReserva(settings),
    getHiggsfield(settings),
  ]);

  // tudo que é por marca sai de uma passada só, para a tela não disparar
  // dezenas de consultas quando a conta tiver muitas marcas
  const porMarca = await Promise.all(
    ativas.map(async (b) => ({
      b,
      horarios: await listTimeslots(b.id).catch(() => []),
      fontes: await listSources(b.id).catch(() => []),
      analise: await ultimaAnalise(b.id).catch(() => null),
    }))
  );

  const influencers = await listInfluencers().catch(() => []);

  const semIg = porMarca.filter(
    ({ b }) => !b.ig_user_id && !process.env[`META_${b.slug.toUpperCase()}_IG_USER_ID`]
  );
  const semSite = ativas.filter((b) => !b.site_url?.trim());
  const semCidade = ativas.filter((b) => !b.cidade?.trim());
  const semHorario = porMarca.filter((m) => m.horarios.length === 0);
  const semFonte = porMarca.filter((m) => m.fontes.length === 0);
  const semAnalise = porMarca.filter((m) => !m.analise);
  const semLinkedin = ativas.filter((b) => !b.linkedin_org_id);

  const passos: Passo[] = [
    {
      chave: "marca",
      titulo: "Cadastrar a primeira marca",
      porque: "Tudo no estúdio pendura numa marca: legenda, horário, conta e arte.",
      feito: ativas.length > 0,
      essencial: true,
      href: "/marcas",
      acao: "Abrir marcas",
      detalhe: "nenhuma marca ativa",
    },
    {
      chave: "ia",
      titulo: "Ligar a IA de texto",
      porque: "É quem escreve legenda, sugestão e o mapa de concorrência.",
      feito: Boolean(ia || iaReserva),
      essencial: true,
      href: "/config",
      acao: "Configurar IA",
      detalhe: "nenhum provedor com URL e chave",
    },
    {
      chave: "instagram",
      titulo: "Conectar o Instagram das marcas",
      porque: "Sem conta conectada o post é escrito, aprovado e não sai do lugar.",
      feito: ativas.length > 0 && semIg.length === 0,
      essencial: true,
      href: "/contas",
      acao: "Conectar contas",
      detalhe: semIg.length ? `falta em ${lista(semIg.map((m) => m.b.nome))}` : undefined,
    },
    {
      // Passo novo, e o mais importante da lista: diz a CONSEQUÊNCIA dos dois
      // passos acima. Conta e horário faltando não atrasam só a publicação;
      // desde a trava da spec R2 eles impedem a marca de receber geração
      // automática, para o crédito não escorrer em conteúdo sem saída.
      chave: "geracao_travada",
      titulo: "Liberar as marcas para gerar conteúdo",
      porque:
        "Marca sem conta conectada e sem horário não recebe geração automática. " +
        "É proposital: evita gastar crédito de IA escrevendo post que não teria por onde sair.",
      feito: ativas.length > 0 && travadas.length === 0,
      essencial: true,
      href: "/marcas",
      acao: "Ver marcas travadas",
      detalhe: travadas.length
        ? `${travadas.length} de ${ativas.length} sem gerar: ${lista(travadas.map((t) => t.nome))}`
        : undefined,
    },
    {
      chave: "horarios",
      titulo: "Definir os horários de publicação",
      porque: "O agendamento automático só acha vaga onde existe janela cadastrada.",
      feito: ativas.length > 0 && semHorario.length === 0,
      essencial: true,
      href: ativas[0] ? `/marcas/${ativas[0].slug}` : "/marcas",
      acao: "Definir horários",
      detalhe: semHorario.length ? `falta em ${lista(semHorario.map((m) => m.b.nome))}` : undefined,
    },
    {
      chave: "imagem",
      titulo: "Ligar a geração de imagem",
      porque: "Sem ela a arte precisa ser enviada à mão em todo post.",
      feito: Boolean(hf),
      essencial: false,
      href: "/config",
      acao: "Configurar Higgsfield",
      detalhe: "chave e segredo da Higgsfield em branco",
    },
    {
      chave: "fontes",
      titulo: "Apontar as fontes de conteúdo",
      porque: "São o combustível das sugestões: sem feed nem concorrente, a IA escreve no vácuo.",
      feito: ativas.length > 0 && semFonte.length === 0,
      essencial: false,
      href: ativas[0] ? `/marcas/${ativas[0].slug}` : "/marcas",
      acao: "Adicionar fontes",
      detalhe: semFonte.length ? `falta em ${lista(semFonte.map((m) => m.b.nome))}` : undefined,
    },
    {
      chave: "site",
      titulo: "Informar o site das marcas",
      porque: "É de onde o analista entende o que a marca vende antes de mapear o mercado.",
      feito: ativas.length > 0 && semSite.length === 0,
      essencial: false,
      href: ativas[0] ? `/marcas/${ativas[0].slug}` : "/marcas",
      acao: "Preencher site",
      detalhe: semSite.length ? `falta em ${lista(semSite.map((b) => b.nome))}` : undefined,
    },
    {
      chave: "cidade",
      titulo: "Informar a cidade das marcas",
      porque: "Sem ela o mapa de concorrência só consegue listar os nacionais.",
      feito: ativas.length > 0 && semCidade.length === 0,
      essencial: false,
      href: ativas[0] ? `/marcas/${ativas[0].slug}` : "/marcas",
      acao: "Preencher cidade",
      detalhe: semCidade.length ? `falta em ${lista(semCidade.map((b) => b.nome))}` : undefined,
    },
    {
      chave: "analise",
      titulo: "Rodar o mapa de concorrência",
      porque: "Mostra contra quem a marca briga e onde ela tem brecha.",
      feito: ativas.length > 0 && semAnalise.length === 0,
      essencial: false,
      href: ativas[0] ? `/marcas/${ativas[0].slug}` : "/marcas",
      acao: "Abrir a marca",
      detalhe: semAnalise.length ? `falta em ${lista(semAnalise.map((m) => m.b.nome))}` : undefined,
    },
    {
      chave: "ciclo",
      titulo: "Ajustar o ciclo diário",
      porque: "É o relógio do quadro: define quando o dia abre, fecha e quantos posts saem.",
      feito: ciclo.ativo && ciclo.horarios.length > 0,
      essencial: false,
      href: "/config",
      acao: "Ajustar ciclo",
      detalhe: ciclo.ativo ? "nenhum horário de abertura" : "ciclo desligado",
    },
    {
      chave: "influencer",
      titulo: "Criar um personagem de UGC",
      porque: "Dá rosto às peças com pessoa e mantém a mesma cara em todos os posts.",
      feito: influencers.some((i) => i.ativo),
      essencial: false,
      href: "/influencers",
      acao: "Criar personagem",
      detalhe: "nenhum personagem ativo",
    },
    {
      chave: "linkedin",
      titulo: "Conectar o LinkedIn",
      porque: "Dobra o alcance do mesmo post. Publicar na Página ainda depende da aprovação da Community Management API.",
      feito: ativas.length > 0 && semLinkedin.length === 0,
      essencial: false,
      href: "/contas",
      acao: "Conectar LinkedIn",
      detalhe: semLinkedin.length ? `falta em ${lista(semLinkedin.map((b) => b.nome))}` : undefined,
    },
  ];

  return {
    passos,
    feitos: passos.filter((p) => p.feito).length,
    total: passos.length,
    essenciaisPendentes: passos.filter((p) => p.essencial && !p.feito).length,
  };
}
