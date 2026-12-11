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

// D22: cartoes das marcas com checagem de prontidao (Instagram, LinkedIn e horarios).
export default async function MarcasPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; todas?: string }>;
}) {
  const { filtro, todas } = await searchParams;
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

      <div className="mb-5 flex flex-wrap gap-2">
        {chip("Todas", brands.length, !filtro, "/marcas")}
        {chip("Com pendência", comPendencia, filtro === "pendencia", "/marcas?filtro=pendencia")}
        {chip("Inativas", inativas, filtro === "inativas", "/marcas?filtro=inativas")}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visiveis.map(({ b, igOk, liOk, horarios, pendente, aprovou }) => {
          // progresso em três etapas: conta, horários e primeiro post aprovado
          const feitos = [igOk, horarios > 0, aprovou].filter(Boolean).length;
          const proxima = !igOk
            ? { texto: "Conectar a conta", href: `/marcas/${b.slug}/conectar` }
            : horarios === 0
              ? { texto: "Definir horários", href: `/marcas/${b.slug}` }
              : !aprovou
                ? { texto: "Criar primeiro post", href: "/criar" }
                : null;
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
