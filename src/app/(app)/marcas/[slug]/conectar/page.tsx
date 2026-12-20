import Link from "next/link";
import { TesteConexao } from "@/components/teste-conexao";
import { notFound } from "next/navigation";
import { getBrand, donosDeContasIg } from "@/server/brands";
import { getOauthSession } from "@/server/oauth";
import { finalizeInstagram, finalizeLinkedin } from "../../actions";
import { PageHeader, btnGhost } from "@/components/ui";

export const dynamic = "force-dynamic";

type Item = { id: string; label: string; sublabel: string; picture: string | null; dono?: string; business?: string | null };

export default async function ConectarPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ s?: string; erro?: string }>;
}) {
  const { slug } = await params;
  const { s, erro } = await searchParams;
  const brand = await getBrand(slug);
  if (!brand) notFound();
  const session = s ? await getOauthSession(s) : null;
  const kind: "instagram" | "linkedin" = session?.kind === "linkedin" ? "linkedin" : "instagram";
  const rede = kind === "linkedin" ? "LinkedIn" : "Instagram";

  const items: Item[] =
    kind === "linkedin"
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session?.orgs ?? []).map((o: any) => ({ id: o.orgId, label: o.name, sublabel: "Página de empresa", picture: null }))
      : // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session?.accounts ?? []).map((a: any) => ({ id: a.igId, label: `@${a.username}`, sublabel: a.page, picture: a.picture, business: a.business ?? null }));

  // Paginas do Facebook que o login alcanca mas que nao tem Instagram ligado.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paginasSemIg: { page: string; business: string | null }[] = (session?.paginasSemIg ?? []) as any;

  // Uma conta do Instagram so pode servir a uma marca. As que ja pertencem a
  // outra aparecem travadas, com o nome da dona, em vez de um botao que leva a
  // marca errada a publicar no feed alheio.
  const donos =
    kind === "instagram"
      ? await donosDeContasIg(items.map((i) => i.id), brand.id)
      : new Map<string, { slug: string; nome: string }>();
  for (const it of items) it.dono = donos.get(it.id)?.nome;

  return (
    <>
      <PageHeader
        title={`Conectar ${rede}`}
        subtitle={`Escolha a conta do produto ${brand.nome}`}
        action={
          <Link href={`/marcas/${slug}`} className={btnGhost}>
            Cancelar
          </Link>
        }
      />

      {/* D24: assistente em tres passos com diagnostico do que falta */}
      {kind === "instagram" && (() => {
        // Antes o passo 1 ficava verde so por existirem contas, mesmo que
        // nenhuma fosse a da marca e todas ja tivessem dona. Agora o que conta
        // e haver uma conta LIVRE para escolher.
        const livres = items.filter((i) => !i.dono);
        const passo1 = items.length > 0;
        const passo2 = livres.length > 0;
        const passo3 = Boolean(brand.ig_user_id);
        const linhas: { ok: boolean; titulo: string; detalhe: string }[] = [
          {
            ok: passo1,
            titulo: "Conta profissional",
            detalhe: passo1
              ? `${items.length} conta(s) alcançadas pelo seu login, ${livres.length} livre(s)`
              : "Entre com a conta do Facebook e autorize o acesso.",
          },
          {
            ok: passo2,
            titulo: "Página vinculada",
            detalhe: passo2
              ? `Escolha uma das ${livres.length} conta(s) livre(s) abaixo.`
              : paginasSemIg.length > 0
                ? `Nenhuma conta livre. Falta vincular um Instagram profissional a: ${paginasSemIg.map((p) => p.page).join(", ")}.`
                : "Nenhuma conta livre: as que seu login alcança já pertencem a outras marcas.",
          },
          {
            ok: passo3,
            titulo: "Permissão de publicação",
            detalhe: passo3 ? "Conta conectada e pronta para publicar." : "Libera depois que os passos 1 e 2 estiverem prontos.",
          },
        ];
        return (
          // P23 opção 1: os três passos viram uma faixa no topo; o pendente fica destacado
          <ol className="mb-6 grid w-full gap-2 sm:grid-cols-3">
            {linhas.map((l, i) => (
              <li key={l.titulo} className={`flex items-start gap-3 rounded-lg border ${l.ok ? "border-line" : "border-warn/40"} bg-panel px-4 py-3 text-sm`}>
                <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${l.ok ? "bg-ok/15 text-ok" : "bg-panel2 text-faint"}`}>
                  {l.ok ? "✓" : i + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-ink">Passo {i + 1} · {l.titulo}</div>
                  <div className={`text-xs ${l.ok ? "text-dim" : "text-warn"}`}>{l.detalhe}</div>
                </div>
              </li>
            ))}
          </ol>
        );
      })()}

      <TesteConexao brandId={brand.id} pronto={Boolean(brand.ig_user_id)} />

      {kind === "instagram" && paginasSemIg.length > 0 && (
        <div className="mb-4 mt-4 rounded-lg border border-line bg-panel p-4">
          <div className="text-sm text-ink">Páginas sem Instagram vinculado</div>
          <p className="mt-1 text-xs text-dim">
            A conta da marca só aparece na lista depois que o Instagram dela for profissional
            (Business ou Criador) e estiver vinculado a uma destas Páginas. Isso se faz no app do
            Instagram, em Configurações · Central de Contas.
          </p>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2">
            {paginasSemIg.map((p) => (
              <li key={p.page} className="truncate text-xs text-faint">
                · {p.page}
                {p.business ? ` (${p.business})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {erro && (
        <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">{erro}</p>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-dim">
          Sessão expirada ou nenhuma conta encontrada.{" "}
          <Link href={`/marcas/${slug}`} className="text-info hover:underline">
            Volte
          </Link>{" "}
          e clique em Conectar de novo.
        </p>
      ) : (
        <div className="grid w-full gap-3 sm:grid-cols-2">
          {items.map((it) => {
            const action =
              kind === "linkedin"
                ? finalizeLinkedin.bind(null, brand.id, brand.slug, s ?? "", it.id)
                : finalizeInstagram.bind(null, brand.id, brand.slug, s ?? "", it.id);
            return (
              <form key={it.id} action={action}>
                <button
                  disabled={Boolean(it.dono)}
                  className="flex w-full items-center gap-3 rounded-lg border border-line bg-panel p-4 text-left transition-colors hover:border-line2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line"
                >
                  {it.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={it.picture}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-panel2 text-[11px] text-dim">
                      {rede[0]}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm text-ink">{it.label}</div>
                    <div className="truncate text-xs text-faint">
                      {it.sublabel}
                      {it.business ? ` · ${it.business}` : ""}
                    </div>
                  </div>
                  {/* P23: cada conta é um cartão com a ação visível */}
                  {it.dono ? (
                    <span className="ml-auto shrink-0 text-xs text-faint">já é da {it.dono}</span>
                  ) : (
                    <span className="ml-auto shrink-0 text-xs text-info">Vincular →</span>
                  )}
                </button>
              </form>
            );
          })}
        </div>
      )}
    </>
  );
}
