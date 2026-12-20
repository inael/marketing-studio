import Link from "next/link";
import type { Brand } from "@/server/brands";

// D24: todas as contas de todas as marcas numa lista, com o estado de cada uma e a acao.
// Fica no topo da tela de Marcas (antes era a tela /contas, que agora redireciona para cá).
// O LinkedIn aparece como "aguarda aprovação" enquanto a conta da marca nao esta vinculada.
export function ContasVisao({ marcas }: { marcas: Brand[] }) {
  // o relógio é lido uma vez, e não a cada marca: assim todas as linhas da
  // tabela contam os dias contra o mesmo instante
  const agora = new Date().getTime();
  const linhas = marcas.flatMap((b) => {
    const igConectada = Boolean(b.ig_user_id) || Boolean(process.env[`META_${b.slug.toUpperCase()}_IG_USER_ID`]);
    const expira = (b as unknown as { ig_token_expira_em?: string | null }).ig_token_expira_em;
    const diasIg = expira ? Math.ceil((new Date(expira).getTime() - agora) / 86400000) : null;
    const liConectada = Boolean(b.linkedin_org_id);
    return [
      {
        key: `${b.slug}-ig`,
        marca: b.nome,
        cor: b.cor_principal,
        rede: "Instagram",
        conta: b.ig_user_id ? `@${b.slug}` : "-",
        estado: igConectada ? (diasIg !== null && diasIg <= 7 ? `Token: ${diasIg} dia(s)` : "Conectada") : "Não conectada",
        ok: igConectada && (diasIg === null || diasIg > 7),
        // o botão abre o diálogo do Facebook direto, no navegador: antes levava
        // para uma página intermediária, e de lá ainda faltava um clique.
        oauth: `/api/connections/instagram/start?brand=${b.slug}`,
        acao: igConectada ? "Reconectar" : "Conectar",
        href: `/marcas/${b.slug}/conectar`,
        verRotulo: "passo a passo",
      },
      {
        key: `${b.slug}-li`,
        marca: b.nome,
        cor: b.cor_principal,
        rede: "LinkedIn",
        conta: liConectada ? b.linkedin_org_id ?? "" : "-",
        estado: liConectada ? "Conectada" : "Aguarda aprovação",
        ok: liConectada,
        oauth: `/api/connections/linkedin/start?brand=${b.slug}`,
        acao: liConectada ? "Reconectar" : "Conectar",
        href: `/marcas/${b.slug}`,
        verRotulo: "ver marca",
      },
    ];
  });

  const ig = linhas.filter((l) => l.rede === "Instagram");
  const li = linhas.filter((l) => l.rede === "LinkedIn");
  const igOk = ig.filter((l) => l.ok).length;
  const liOk = li.filter((l) => l.ok).length;

  const icone = (rede: string) =>
    rede === "Instagram" ? (
      <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="currentColor">
        <path d="M4.5 9h3.2v10.5H4.5V9zm1.6-5a1.85 1.85 0 1 1 0 3.7 1.85 1.85 0 0 1 0-3.7zM10 9h3.1v1.4h.05c.43-.82 1.5-1.68 3.08-1.68 3.3 0 3.9 2.17 3.9 5v5.78h-3.2v-5.12c0-1.22-.02-2.8-1.7-2.8-1.71 0-1.97 1.33-1.97 2.72v5.2H10V9z" />
      </svg>
    );

  return (
    <div className="space-y-8">

      {/* resumo por rede */}
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { rede: "Instagram", ok: igOk, total: ig.length },
          { rede: "LinkedIn", ok: liOk, total: li.length },
        ].map((r) => (
          <div key={r.rede} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-panel p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-panel2 text-warn">{icone(r.rede)}</span>
              <div>
                <div className="text-sm font-semibold text-ink">{r.rede}</div>
                <div className="text-xs text-faint">{r.total} marca(s)</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-semibold text-ink">{r.ok}<span className="text-base text-faint"> / {r.total}</span></div>
              <div className="text-xs text-dim">conectadas</div>
            </div>
          </div>
        ))}
      </div>

      {/* aviso único (template P16, opção 1): diz o que falta uma vez, antes da tabela */}
      {linhas.some((l) => !l.ok) && (
        <p className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {ig.length - igOk > 0 && <span>{ig.length - igOk} Instagram sem conexão. </span>}
          {li.length - liOk > 0 && <span>{li.length - liOk} LinkedIn aguardando. O LinkedIn só publica depois que a Community Management API for aprovada. </span>}
          Cada linha abaixo termina com a ação de resolver.
        </p>
      )}

      {/* lista: uma linha por conta, com a mesma altura e as mesmas colunas */}
      {/* lista em tabela: as colunas do cabeçalho e de cada linha são as mesmas */}
      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        {/* min-w: em tela estreita a tabela rola na horizontal em vez de
            espremer as colunas ate um texto invadir o outro */}
        <table className="w-full min-w-[52rem] table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[20%]" />
            <col className="w-[26%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-panel2/50 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-faint">
              <th scope="col" className="border-r border-line/60 px-5 py-3 font-bold last:border-r-0">Marca</th>
              <th scope="col" className="border-r border-line/60 px-5 py-3 font-bold last:border-r-0">Rede</th>
              <th scope="col" className="border-r border-line/60 px-5 py-3 font-bold last:border-r-0">Conta</th>
              <th scope="col" className="border-r border-line/60 px-5 py-3 font-bold last:border-r-0">Estado</th>
              <th scope="col" className="px-5 py-3 text-right font-bold"><span className="sr-only">Ação</span></th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.key} className="border-b border-line/60 last:border-b-0">
                <td className="border-r border-line/60 px-5 py-3.5 align-middle last:border-r-0">
                  <span className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="h-7 w-1 shrink-0 rounded-full" style={{ background: l.cor }} />
                    <span className="truncate font-medium text-ink">{l.marca}</span>
                  </span>
                </td>
                <td className="border-r border-line/60 px-5 py-3.5 align-middle last:border-r-0">
                  <span className="flex items-center gap-2 text-dim">
                    <span aria-hidden>{icone(l.rede)}</span>
                    {l.rede}
                  </span>
                </td>
                <td className="border-r border-line/60 px-5 py-3.5 align-middle last:border-r-0">
                  <span className="block truncate font-mono text-xs text-faint">{l.conta}</span>
                </td>
                <td className="border-r border-line/60 px-5 py-3.5 align-middle last:border-r-0">
                  <span className={`inline-flex w-full max-w-48 items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${l.ok ? "border-ok/30 bg-ok/10 text-ok" : "border-warn/30 bg-warn/10 text-warn"}`}>
                    <span aria-hidden>{l.ok ? "●" : "○"}</span>
                    <span className="truncate">{l.estado}</span>
                  </span>
                </td>
                <td className="border-r border-line/60 px-5 py-3.5 align-middle last:border-r-0">
                  {/* grade: o botão ocupa sempre a mesma coluna à direita, então fica alinhado em todas as linhas */}
                  <span className="grid grid-cols-[auto_8rem] items-center justify-end gap-3">
                    <Link href={l.href} className="whitespace-nowrap text-[11px] text-faint hover:text-dim">
                      {l.verRotulo}
                    </Link>
                    {/* <a> cru, não <Link>: a rota responde com redirect para o
                        diálogo do Facebook/LinkedIn, que é externo ao app. */}
                    <a
                      href={l.oauth}
                      title={
                        l.rede === "LinkedIn" && !l.ok
                          ? "Abre o LinkedIn para autorizar. A publicação só funciona depois que a Community Management API for aprovada."
                          : `Abre o ${l.rede} no navegador para autorizar a conta`
                      }
                      className={`inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-opacity hover:opacity-90 ${
                        l.ok ? "border border-line text-dim hover:text-ink" : "bg-ink text-canvas"
                      }`}
                    >
                      {l.acao}
                      <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
                      </svg>
                    </a>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
