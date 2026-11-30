import { salvarSegredo, removerSegredo } from "@/app/(app)/config/cofre-actions";
import { COFRE_ITENS, chaveCofre, lerRegistro } from "@/server/cofre";
import { inputCls, btnGhost } from "@/components/ui";

// D40: cofre por marca. So mostra se o valor esta guardado; nunca o valor.

const svgProps = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "aria-hidden": true, className: "h-4 w-4", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const ICONE_ITEM: Record<string, React.ReactNode> = {
  // cadeado: senha
  "Senha da conta Instagram": (
    <svg {...svgProps}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
  ),
  // chave: token de acesso
  "Token do LinkedIn": (
    <svg {...svgProps}><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M14 9l2 2" /></svg>
  ),
  // envelope: e-mail
  "Chave de e-mail": (
    <svg {...svgProps}><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></svg>
  ),
};

const ICONE_PADRAO = (
  <svg {...svgProps}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
);

export function Cofre({ marcas, settings }: { marcas: { slug: string; nome: string }[]; settings: Record<string, string> }) {
  const registro = lerRegistro(settings).slice(0, 5);
  return (
    <section id="cofre" className="mb-8 w-full space-y-5 rounded-xl border border-line bg-panel/50 p-6">
      <h2 className="text-sm font-semibold text-ink">Cofre por marca</h2>
      <p className="text-xs text-dim">
        Senhas e chaves ficam guardadas e nunca são mostradas de volta. Para trocar, digite um novo valor.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
      {marcas.map((m) => (
        <div key={m.slug} className="min-w-0 rounded-xl border border-line bg-panel p-4">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-panel2 text-warn">{ICONE_PADRAO}</span>
            <span className="text-sm font-semibold text-ink">{m.nome}</span>
          </div>
          <ul className="space-y-3">
            {COFRE_ITENS.map((item) => {
              const chave = chaveCofre(m.slug, item);
              const ok = Boolean(settings[chave]);
              return (
                <li key={item} className="rounded-lg border border-line/60 bg-canvas/40 p-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-panel2 text-dim">{ICONE_ITEM[item] ?? ICONE_PADRAO}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-ink">{item}</div>
                      <div className={`text-xs ${ok ? "text-ok" : "text-faint"}`}>
                        {ok ? `•••• ${settings[`${chave}.ult4`] ?? ""} · criado em ${settings[`${chave}.criado`] ? new Date(settings[`${chave}.criado`]).toLocaleDateString("pt-BR") : "-"}` : "não configurado"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <form action={salvarSegredo} className="flex min-w-0 flex-1 gap-2">
                      <input type="hidden" name="slug" value={m.slug} />
                      <input type="hidden" name="item" value={item} />
                      <input name="valor" type="password" autoComplete="new-password" placeholder="novo valor" className={`${inputCls} min-w-0 flex-1 text-xs`} />
                      <button className={`${btnGhost} shrink-0 text-xs`}>Salvar</button>
                    </form>
                    {ok && (
                      <form action={removerSegredo} className="shrink-0">
                        <input type="hidden" name="slug" value={m.slug} />
                        <input type="hidden" name="item" value={item} />
                        <button className="px-1 text-xs text-bad hover:underline">remover</button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wide text-faint">Últimas alterações</div>
        {registro.length === 0 ? (
          <p className="mt-1 text-xs text-faint">Nenhuma alteração ainda.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-xs text-dim">
            {registro.map((r, i) => (
              <li key={i}>
                {new Date(r.quando).toLocaleString("pt-BR")} · {r.autor ?? "alguém"} {r.acao} &ldquo;{r.item}&rdquo; em @{r.marca}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
