import Link from "next/link";
import { listAllBrands, avatarOf } from "@/server/brands";
import { getMarcaAtivaSlug } from "@/server/marca-ativa";
import { listTimeslots } from "@/server/timeslots";
import { PageHeader, btnGhost } from "@/components/ui";
import { Avatar } from "@/components/avatar";
import { refreshBrandPhotos } from "./actions";
import { ContasVisao } from "@/components/contas-visao";
import { postsAnalytics, listPosts } from "@/server/posts";

export const dynamic = "force-dynamic";

/**
 * O que ainda falta nesta marca, em uma frase e um link.
 *
 * Mora fora do JSX porque as duas visões precisam da MESMA resposta: se a
 * tabela e o cartão calculassem isso cada um por si, um diria "conectar a
 * conta" e o outro "definir horários" para a mesma marca no dia em que alguém
 * mexesse num dos dois.
 */
function proximoPasso(
  slug: string,
  igOk: boolean,
  horarios: number,
  aprovou: boolean
): { texto: string; href: string } | null {
  if (!igOk) return { texto: "Conectar a conta", href: `/marcas/${slug}/conectar` };
  if (horarios === 0) return { texto: "Definir horários", href: `/marcas/${slug}` };
  if (!aprovou) return { texto: "Criar primeiro post", href: "/criar" };
  return null;
}

const VISOES = ["cards", "tabela"] as const;
type Visao = (typeof VISOES)[number];

// D22: marcas com checagem de prontidao (Instagram, LinkedIn e horarios), em
// cartoes ou em tabela.
export default async function MarcasPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; todas?: string; visao?: string }>;
}) {
  const { filtro, todas, visao: visaoParam } = await searchParams;
  /**
   * Cartões ou tabela, escolhido na URL e não num estado de cliente.
   *
   * Na URL a escolha sobrevive ao recarregar, pode ser guardada nos favoritos e
   * mandada para outra pessoa já na visão certa. Guardada só na memória da
   * aba, ela se perderia a cada volta para a tela.
   */
  const visao: Visao = (VISOES as readonly string[]).includes(visaoParam ?? "")
    ? (visaoParam as Visao)
    : "cards";
  const todosOsBrands = await listAllBrands();
  const { deleted } = await postsAnalytics();
  const janelas = await Promise.all(todosOsBrands.map((b) => listTimeslots(b.id)));
  const posts = await listPosts();

  /**
   * O seletor do cabeçalho vale aqui também.
   *
   * Escolher "IT Booster" lá em cima avisa "Painel mostrando IT Booster" e esta
   * tela continuava listando as oito marcas: o painel prometia um recorte e
   * entregava outro, que é o tipo de incoerência que faz duvidar do resto.
   * `?todas=1` desfaz o recorte só nesta visita, sem mexer na escolha global —
   * sair daqui com o seletor trocado seria efeito colateral escondido.
   */
  const marcaDoCookie = await getMarcaAtivaSlug();
  const foco = todas ? null : (todosOsBrands.find((b) => b.slug === marcaDoCookie) ?? null);
  const brands = foco ? todosOsBrands.filter((b) => b.id === foco.id) : todosOsBrands;

  const linhas = brands.map((b) => {
    const i = todosOsBrands.findIndex((x) => x.id === b.id);
    const igOk = Boolean(b.ig_user_id) || Boolean(process.env[`META_${b.slug.toUpperCase()}_IG_USER_ID`]);
    const liOk = Boolean(b.linkedin_org_id);
    const horarios = janelas[i].length;
    const pendente = !igOk || !liOk || horarios === 0;
    // Cartões com progresso (template P15, opção 1): o primeiro post aprovado conta como terceira etapa
    const aprovou = posts.some((p) => p.brand_id === b.id && !p.deleted_at && (p.status === "approved" || p.status === "scheduled" || p.status === "published"));
    return { b, igOk, liOk, horarios, pendente, aprovou };
  });

  const ativas = brands.filter((b) => b.ativo).length;
  const comPendencia = linhas.filter((l) => l.pendente).length;
  const prontas = linhas.filter((l) => l.b.ativo && !l.pendente).length;
  const inativas = brands.length - ativas;
  // M14: o que trava vem primeiro (pendencia antes de tudo), depois o resto na ordem do cadastro
  const visiveis = linhas
    .filter((l) => {
      if (filtro === "pendencia") return l.pendente;
      if (filtro === "inativas") return !l.b.ativo;
      return true;
    })
    .sort((a, b) => Number(b.pendente) - Number(a.pendente));

  /**
   * O endereço desta tela com um dos eixos trocado.
   *
   * Dois eixos independentes (que marcas mostrar, como mostrar) num link só:
   * sem isto, clicar em "Tabela" apagava o filtro "Com pendência" e clicar no
   * filtro voltava para cartões.
   */
  const url = (f: string | null, v: Visao = visao) => {
    const q = new URLSearchParams();
    if (f) q.set("filtro", f);
    if (v !== "cards") q.set("visao", v);
    if (todas) q.set("todas", "1");
    const s = q.toString();
    return s ? `/marcas?${s}` : "/marcas";
  };

  const chip = (label: string, n: number, on: boolean, href: string) => (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${
        on ? "border-line2 bg-panel2 text-ink" : "border-line text-dim hover:text-ink"
      }`}
    >
      {label} <span className="text-faint">{n}</span>
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Marcas"
        subtitle={`${brands.length} produtos · ${prontas} prontos para publicar · ${comPendencia} com pendência · ${deleted} posts excluídos`}
        action={
          <form action={refreshBrandPhotos}>
            <button className={btnGhost} title="Puxa a foto de perfil das contas Instagram conectadas">
              Atualizar fotos
            </button>
          </form>
        }
      />

      {/* Dizer que a tela está recortada, e como sair do recorte. Filtro que
          age sem se anunciar faz a pessoa concluir que faltam marcas. */}
      {foco && (
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-xs">
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: foco.cor_principal }} />
          <span className="text-dim">
            Mostrando só <span className="font-semibold text-ink">{foco.nome}</span>, a marca escolhida no
            cabeçalho.
          </span>
          <Link href="/marcas?todas=1" className="ml-auto text-info hover:underline">
            ver todas as {todosOsBrands.length} marcas
          </Link>
        </div>
      )}

      {/* contas de todas as marcas: a visão consolidada que antes era a tela /contas */}
      <section id="contas" className="mb-8 scroll-mt-8">
        <h2 className="mb-3 text-sm font-semibold text-ink">Contas conectadas</h2>
        <ContasVisao marcas={brands} />
      </section>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {chip("Todas", brands.length, !filtro, url(null))}
        {chip("Com pendência", comPendencia, filtro === "pendencia", url("pendencia"))}
        {chip("Inativas", inativas, filtro === "inativas", url("inativas"))}

        {/* Tabela e cartões são duas leituras da MESMA lista, não duas telas: a
            tabela compara oito marcas de uma vez, o cartão conta a história de
            uma. O alternador fica aqui, à direita dos filtros, porque é a mesma
            barra de "como eu quero ver esta lista". */}
        <div
          role="group"
          aria-label="Como ver a lista"
          className="ml-auto flex overflow-hidden rounded-lg border border-line"
        >
          {[
            {
              v: "cards" as const,
              rotulo: "Cartões",
              icone: (
                <>
                  <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                  <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                  <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                  <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
                </>
              ),
            },
            {
              v: "tabela" as const,
              rotulo: "Tabela",
              icone: (
                <>
                  <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
                  <path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v15" />
                </>
              ),
            },
          ].map((o) => {
            const on = visao === o.v;
            return (
              <Link
                key={o.v}
                href={url(filtro ?? null, o.v)}
                aria-current={on ? "true" : undefined}
                title={`Ver como ${o.rotulo.toLowerCase()}`}
                className={`inline-flex min-h-9 items-center gap-1.5 border-r border-line px-3 text-xs transition-colors last:border-r-0 ${
                  on ? "bg-panel2 font-semibold text-ink" : "bg-panel text-dim hover:text-ink"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden
                  className="h-4 w-4"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {o.icone}
                </svg>
                <span className="hidden sm:inline">{o.rotulo}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {visao === "tabela" && (
        <div className="overflow-x-auto rounded-xl border border-line bg-panel">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">
              Marcas, com o estado das contas, dos horários e do primeiro post. A linha inteira abre a marca.
            </caption>
            <thead>
              <tr className="border-b border-line text-left text-xs text-faint">
                <th className="px-4 py-2.5 font-medium">Marca</th>
                <th className="px-3 py-2.5 font-medium">Instagram</th>
                <th className="px-3 py-2.5 font-medium">LinkedIn</th>
                <th className="px-3 py-2.5 text-center font-medium">Horários</th>
                <th className="px-3 py-2.5 font-medium">Etapas</th>
                <th className="px-3 py-2.5 font-medium">O que falta</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map(({ b, igOk, liOk, horarios, aprovou }) => {
                const feitos = [igOk, horarios > 0, aprovou].filter(Boolean).length;
                const proxima = proximoPasso(b.slug, igOk, horarios, aprovou);
                return (
                  // A linha inteira é o link, não só o nome: num alvo de 720 px
                  // de largura, obrigar a acertar as 12 letras do nome é o tipo
                  // de precisão que não se pede a ninguém.
                  <tr key={b.id} className="group border-b border-line/60 last:border-b-0 hover:bg-panel2/60">
                    <td className="px-4 py-0">
                      <Link href={`/marcas/${b.slug}`} className="flex items-center gap-2.5 py-2.5">
                        <span aria-hidden className="h-6 w-1 shrink-0 rounded-full" style={{ background: b.cor_principal }} />
                        <Avatar src={avatarOf(b)} nome={b.nome} cor={b.cor_principal} size={28} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink group-hover:underline">
                            {b.nome}
                            {!b.ativo && <span className="ml-1.5 text-[11px] font-normal text-faint">inativa</span>}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-faint">@{b.slug}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      {igOk ? (
                        <span className="text-xs text-ok">conectado</span>
                      ) : (
                        <Link href={`/marcas/${b.slug}/conectar`} className="text-xs text-warn hover:underline">
                          pendente
                        </Link>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {liOk ? (
                        <span className="text-xs text-ok">conectado</span>
                      ) : (
                        <span className="text-xs text-faint">aguarda aprovação</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`text-xs tabular-nums ${horarios > 0 ? "text-dim" : "text-warn"}`}>
                        {horarios}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-panel2">
                          <span
                            className={`block h-full rounded-full ${feitos === 3 ? "bg-ok" : "bg-warn"}`}
                            style={{ width: `${(feitos / 3) * 100}%` }}
                          />
                        </span>
                        <span className="text-[11px] tabular-nums text-faint">{feitos}/3</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {proxima ? (
                        <Link href={proxima.href} className="text-xs text-info hover:underline">
                          {proxima.texto} →
                        </Link>
                      ) : (
                        <span className="text-xs text-faint">nada: está pronta</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className={visao === "tabela" ? "hidden" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>
        {visiveis.map(({ b, igOk, liOk, horarios, pendente, aprovou }) => {
          // progresso em três etapas: conta, horários e primeiro post aprovado
          const feitos = [igOk, horarios > 0, aprovou].filter(Boolean).length;
          const proxima = proximoPasso(b.slug, igOk, horarios, aprovou);
          return (
          <div key={b.id} className="group relative overflow-hidden rounded-lg border border-line bg-panel p-5 transition-colors hover:border-line2">
            <span className="absolute inset-y-0 left-0 w-1" style={{ background: b.cor_principal }} />
            <Link href={`/marcas/${b.slug}`} className="flex items-center gap-3">
              {/* Avatar, e não <img> cru: quando a foto do IG expira, ele cai
                  na inicial na cor da marca em vez do ícone de imagem quebrada,
                  que era justamente o que aparecia nos oito cartões. */}
              <Avatar src={avatarOf(b)} nome={b.nome} cor={b.cor_principal} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-ink">{b.nome}</span>
                  {!b.ativo && <span className="shrink-0 text-[11px] text-faint">inativa</span>}
                </div>
                <div className="font-mono text-xs text-faint">@{b.slug}</div>
              </div>
            </Link>

            <p className="mt-3 line-clamp-2 min-h-8 text-xs leading-relaxed text-dim">
              {b.tom_voz || "sem tom de voz definido"}
            </p>

            {/* checagens de prontidao: o que falta aparece em amarelo, com o link para a secao certa */}
            <ul className="mt-4 space-y-1 text-xs">
              <li>
                {igOk ? (
                  <span className="text-ok">✓ Instagram conectado</span>
                ) : (
                  <Link href={`/marcas/${b.slug}/conectar`} className="text-warn hover:underline">
                    ○ Instagram pendente → conectar
                  </Link>
                )}
              </li>
              <li>
                {liOk ? (
                  <span className="text-ok">✓ LinkedIn conectado</span>
                ) : (
                  <Link href={`/marcas/${b.slug}`} className="text-faint hover:text-dim">
                    ○ LinkedIn aguarda aprovação
                  </Link>
                )}
              </li>
              <li>
                {horarios > 0 ? (
                  <span className="text-dim">✓ Horários {horarios} por semana</span>
                ) : (
                  <Link href={`/marcas/${b.slug}`} className="text-warn hover:underline">
                    ○ Sem horários fixos → definir
                  </Link>
                )}
              </li>
            </ul>

            <div className="mt-3 truncate text-[11px] text-faint">{b.site_url?.replace(/^https?:\/\//, "")}</div>
            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] text-faint">
                <span>{feitos} de 3 etapas</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-panel2" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={feitos} aria-label="Etapas da marca">
                <div className={`h-full rounded-full ${feitos === 3 ? "bg-ok" : "bg-warn"}`} style={{ width: `${(feitos / 3) * 100}%` }} />
              </div>
            </div>
            {proxima && (
              <Link href={proxima.href} className={`${btnGhost} mt-3 w-full justify-center`}>
                {proxima.texto} →
              </Link>
            )}
            {pendente && <span className="sr-only">com pendência</span>}
          </div>
          );
        })}
      </div>
    </>
  );
}
