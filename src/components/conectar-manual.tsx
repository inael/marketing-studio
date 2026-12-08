"use client";

import { useState, useTransition } from "react";
import { conectarInstagramManual, conectarLinkedinManual } from "@/app/(app)/marcas/actions";

type Rede = "instagram" | "linkedin";

type Props = {
  brandId: string;
  slug: string;
  rede: Rede;
  marca: string;
  /** para onde o botão de conectar leva */
  href: string;
  conectado: boolean;
};

/**
 * O prompt que a pessoa cola no Claude Code quando o botão não completa.
 *
 * É específico de propósito: diz o campo exato a buscar e o formato da
 * resposta. Um prompt vago ("pegue minhas credenciais do Instagram") devolve
 * um passeio pela documentação, não o número que falta colar aqui.
 */
function promptDe(rede: Rede, marca: string): string {
  if (rede === "instagram") {
    return [
      `Preciso conectar a conta do Instagram da marca "${marca}" ao Marketing Studio.`,
      ``,
      `O que eu preciso receber de você, só isso:`,
      `1. IG_USER_ID: o id numérico da conta comercial do Instagram (campo instagram_business_account.id)`,
      `2. PAGE_TOKEN: o token de acesso da Página do Facebook ligada a essa conta`,
      ``,
      `Como obter, usando o token de usuário que eu já tenho no Graph API Explorer`,
      `(https://developers.facebook.com/tools/explorer/), app "IT Booster Master":`,
      ``,
      `  GET /me/accounts?fields=name,access_token,instagram_business_account{id,username}`,
      ``,
      `Ache na resposta a Página cuja instagram_business_account.username bate com a marca.`,
      `Me devolva o id e o access_token daquela Página, nada mais.`,
      ``,
      `Confira antes de me entregar, para eu não colar um token morto:`,
      `  GET /<IG_USER_ID>?fields=username&access_token=<PAGE_TOKEN>`,
      `Tem que responder com o username certo.`,
    ].join("\n");
  }
  return [
    `Preciso conectar a página do LinkedIn da marca "${marca}" ao Marketing Studio.`,
    ``,
    `O que eu preciso receber de você:`,
    `1. ORG_ID: o id numérico da organização (o número em urn:li:organization:NUMERO)`,
    `2. ACCESS_TOKEN: token com os escopos w_organization_social e r_organization_social`,
    ``,
    `Como obter:`,
    `  GET https://api.linkedin.com/v2/organizationAcls?q=roleAssignee&role=ADMINISTRATOR`,
    `  (com o header Authorization: Bearer <seu token>)`,
    ``,
    `Me devolva só o ORG_ID e o ACCESS_TOKEN.`,
  ].join("\n");
}

export function ConectarManual({ brandId, slug, rede, marca, href, conectado }: Props) {
  const [aberto, setAberto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [id, setId] = useState("");
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const nome = rede === "instagram" ? "Instagram" : "LinkedIn";
  const rotuloId = rede === "instagram" ? "ID da conta do Instagram" : "ID da organização";

  async function copiar() {
    try {
      await navigator.clipboard.writeText(promptDe(rede, marca));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setMsg({ tipo: "erro", texto: "o navegador não deixou copiar; selecione o texto à mão" });
    }
  }

  function salvar() {
    setMsg(null);
    iniciar(async () => {
      const r =
        rede === "instagram"
          ? await conectarInstagramManual(brandId, slug, id, token)
          : await conectarLinkedinManual(brandId, slug, id, token);
      if (r.ok) {
        setMsg({ tipo: "ok", texto: `${nome} conectado.` });
        setToken("");
      } else {
        setMsg({ tipo: "erro", texto: r.erro ?? "não deu certo" });
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-ink px-3.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
        >
          {conectado ? `Reconectar ${nome}` : `Conectar ${nome}`}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-3.5 w-3.5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 17 17 7M9 7h8v8" />
          </svg>
        </a>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          className="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-[12px] text-dim transition-colors hover:border-line2 hover:text-ink"
        >
          {aberto ? "esconder o jeito manual" : "o botão não funcionou?"}
        </button>
      </div>

      {aberto && (
        <div className="space-y-3 rounded-lg border border-line bg-panel2/60 p-3">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] leading-relaxed text-dim">
                Cole este pedido no Claude Code. Ele devolve os dois valores, e você cola abaixo.
              </p>
              <button
                type="button"
                onClick={copiar}
                className="inline-flex min-h-8 shrink-0 items-center rounded-md border border-line px-2.5 text-[11px] text-dim transition-colors hover:border-line2 hover:text-ink"
              >
                {copiado ? "copiado" : "copiar pedido"}
              </button>
            </div>
            <pre className="mt-1.5 max-h-44 overflow-auto rounded-md border border-line bg-canvas p-2.5 text-[10px] leading-relaxed text-faint">
              {promptDe(rede, marca)}
            </pre>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">{rotuloId}</span>
              <input
                value={id}
                onChange={(e) => setId(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Token</span>
              {/* type password: o token é segredo e a tela costuma estar
                  compartilhada quando alguém pede ajuda para conectar */}
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-ink"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={salvar}
              disabled={pendente || !id.trim() || !token.trim()}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-ink px-3.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pendente && (
                <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-canvas/40 border-t-canvas" />
              )}
              {pendente ? "conferindo com a rede" : "Salvar conexão"}
            </button>
            {msg && (
              <span
                role={msg.tipo === "erro" ? "alert" : undefined}
                className={`text-[11px] leading-relaxed ${msg.tipo === "ok" ? "text-ok" : "text-bad"}`}
              >
                {msg.texto}
              </span>
            )}
          </div>
          {rede === "instagram" && (
            <p className="text-[10px] leading-relaxed text-faint">
              O token é conferido na Meta antes de ser gravado. Se estiver inválido, nada é salvo
              e a marca não fica marcada como conectada por engano.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
