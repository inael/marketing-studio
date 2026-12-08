import { redirect } from "next/navigation";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { AppShell } from "@/components/side-nav";
import { listAllBrands, avatarOf } from "@/server/brands";
import { getMarcaAtivaSlug } from "@/server/marca-ativa";
import { contagensMenu } from "@/server/menu-contagens";
import { levantarPendencias } from "@/server/pendencias";
import { AvisoPendencias } from "@/components/aviso-pendencias";
import { SeloHiggsfield } from "@/components/selo-higgsfield";
import { estadoDaSessao } from "@/server/higgsfield-assinatura";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let ctx: Awaited<ReturnType<typeof getLogtoContext>>;
  try {
    ctx = await getLogtoContext(logtoConfig, { fetchUserInfo: true });
  } catch {
    // Sessão velha (refresh token expirado → oidc.invalid_grant) ou Logto fora:
    // manda pro sign-in pra renovar o cookie em vez de estourar 500.
    redirect("/logto/sign-in");
  }
  const { isAuthenticated, claims, userInfo } = ctx;
  if (!isAuthenticated) redirect("/logto/sign-in");

  const who = userInfo?.name ?? claims?.name ?? claims?.email ?? claims?.sub ?? "conta";
  const picture = (userInfo?.picture ?? claims?.picture) as string | undefined;

  // D05: marca ativa (cookie) e lista de marcas para o seletor global
  const [brands, slug, contagens, pend, sessaoHf] = await Promise.all([
    listAllBrands(),
    getMarcaAtivaSlug(),
    contagensMenu(),
    // banco sem as migrations novas nao pode derrubar o app inteiro
    levantarPendencias().catch(() => null),
    // idem: sem a credencial gravada o selo aparece apagado, e nao quebra
    estadoDaSessao().catch(() => ({
      ativa: false,
      motivo: "não consegui ler o estado da Higgsfield",
      expiraEm: null,
    })),
  ]);
  const marcas = brands
    .filter((b) => b.ativo)
    .map((b) => ({ slug: b.slug, nome: b.nome, cor: b.cor_principal, avatar: avatarOf(b) }));
  const marcaAtiva = marcas.some((m) => m.slug === slug) ? slug : null;

  return (
    <AppShell
      who={String(who)}
      picture={picture}
      marcas={marcas}
      marcaAtiva={marcaAtiva}
      contagens={contagens}
      selo={<SeloHiggsfield estado={sessaoHf} />}
    >
      {pend && (
        <AvisoPendencias
          resumo={{
            feitos: pend.feitos,
            total: pend.total,
            essenciaisPendentes: pend.essenciaisPendentes,
            // só os três primeiros: a lista inteira vive em /comecar
            proximos: pend.passos
              .filter((x) => !x.feito)
              .sort((a, b) => (a.essencial === b.essencial ? 0 : a.essencial ? -1 : 1))
              .slice(0, 3)
              .map((x) => ({
                chave: x.chave,
                titulo: x.titulo,
                porque: x.porque,
                href: x.href,
                acao: x.acao,
                detalhe: x.detalhe,
              })),
          }}
        />
      )}
      {children}
    </AppShell>
  );
}
