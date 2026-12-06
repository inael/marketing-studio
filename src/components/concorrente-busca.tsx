"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCompetitor } from "@/app/(app)/marcas/actions";
import { usernameInstagram } from "@/lib/instagram";
import { btnGhost } from "@/components/ui";

type Achado = {
  username: string;
  nome?: string | null;
  picture?: string | null;
  seguidores?: number | null;
  posts?: number | null;
  bio?: string | null;
  semConta?: boolean;
};

const milhar = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} mi` : n >= 1_000 ? `${(n / 1_000).toFixed(1)} mil` : String(n);

/**
 * Campo de concorrente que confere antes de salvar.
 *
 * Aceita o que a pessoa tiver em mãos — link, @nome ou só o nome — e mostra o
 * perfil encontrado para ela reconhecer quem é. Salvar um handle errado era
 * silencioso: a marca ficava com um concorrente que não existe e as sugestões
 * vinham mais pobres sem que ninguém soubesse por quê.
 */
export function ConcorrenteBusca({ brandId, slug }: { brandId: string; slug: string }) {
  const router = useRouter();
  const [termo, setTermo] = useState("");
  const [achado, setAchado] = useState<Achado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [salvando, startSalvar] = useTransition();

  async function buscar() {
    const limpo = usernameInstagram(termo);
    if (!limpo) {
      setAchado(null);
      setErro("Não reconheci um perfil aí. Vale @nome, o nome ou o link do Instagram.");
      return;
    }
    setBuscando(true);
    setErro(null);
    setAchado(null);
    try {
      const r = await fetch("/api/concorrentes/buscar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, termo }),
      });
      const d = await r.json();
      if (r.ok) setAchado(d as Achado);
      else {
        setErro(d.error ?? "não encontrei");
        // mesmo sem achar, dá para adicionar na mão: o Graph não enxerga conta
        // pessoal, mas o perfil pode existir e ser útil como referência.
        if (d.username) setAchado({ username: d.username, semConta: true });
      }
    } catch {
      setErro("falha ao consultar agora");
    } finally {
      setBuscando(false);
    }
  }

  function adicionar(username: string) {
    startSalvar(async () => {
      const r = await addCompetitor(brandId, slug, username);
      if (!r.ok) {
        setErro(r.error ?? "não deu para adicionar");
        return;
      }
      setTermo("");
      setAchado(null);
      setErro(null);
      router.refresh();
    });
  }

  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              buscar();
            }
          }}
          placeholder="@perfil, nome ou link do Instagram"
          aria-label="Procurar concorrente no Instagram"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel2 px-3 py-2 text-sm text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-line2"
        />
        <button type="button" onClick={buscar} disabled={buscando || !termo.trim()} className={btnGhost}>
          {buscando ? "procurando…" : "Procurar"}
        </button>
      </div>

      {erro && (
        <p role="alert" className="mt-2 text-xs text-warn">
          {erro}
        </p>
      )}

      {achado && (
        <div className="mt-2 flex items-center gap-3 rounded-lg border border-line bg-panel2 p-3">
          {achado.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={achado.picture}
              alt=""
              referrerPolicy="no-referrer"
              className="h-11 w-11 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-panel text-sm font-semibold text-faint" aria-hidden>
              {achado.username[0]?.toUpperCase() ?? "?"}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-ink">{achado.nome || `@${achado.username}`}</div>
            <div className="truncate text-xs text-faint">
              <span className="font-mono">@{achado.username}</span>
              {achado.seguidores != null && <> · {milhar(achado.seguidores)} seguidores</>}
              {achado.posts != null && <> · {milhar(achado.posts)} posts</>}
              {achado.semConta && <> · não deu para conferir</>}
            </div>
            {achado.bio && <p className="mt-0.5 line-clamp-1 text-xs text-dim">{achado.bio}</p>}
          </div>
          <button
            type="button"
            onClick={() => adicionar(achado.username)}
            disabled={salvando}
            className="shrink-0 rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {salvando ? "adicionando…" : "Adicionar"}
          </button>
        </div>
      )}
    </div>
  );
}
