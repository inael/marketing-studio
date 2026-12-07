import { listInfluencers } from "@/server/influencers";
import { listAllBrands } from "@/server/brands";
import { PageHeader, inputCls, labelCls } from "@/components/ui";
import { InfluencerCard } from "@/components/influencer-card";
import { gerarComIA, criarNaMao } from "./actions";

export const dynamic = "force-dynamic";

export default async function InfluencersPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; novo?: string }>;
}) {
  const { erro, novo } = await searchParams;
  const [lista, brands] = await Promise.all([listInfluencers(), listAllBrands()]);
  const ativas = brands.filter((b) => b.ativo);
  const corDaMarca = new Map(brands.map((b) => [b.id, b.cor_principal]));
  const nomeDaMarca = new Map(brands.map((b) => [b.id, b.nome]));

  return (
    <>
      <PageHeader
        title="Influenciadores"
        subtitle="Personagens que aparecem nas peças de UGC. A ficha de aparência é o que mantém a mesma pessoa de um post para o outro."
      />

      {erro && (
        <p role="alert" className="mb-5 rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {erro}
        </p>
      )}

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <form action={gerarComIA} className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-5">
          <div>
            <h2 className="text-sm font-semibold text-ink">Criar com IA</h2>
            <p className="mt-0.5 text-xs text-faint">
              A IA inventa nome, história e a ficha de aparência detalhada. Depois é só gerar o retrato e
              conferir se é a pessoa que você imaginou.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="brand_id">Marca</label>
              <select id="brand_id" name="brand_id" className={inputCls} defaultValue="">
                <option value="">todas as marcas</option>
                {ativas.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="quantidade">Quantos</label>
              <select id="quantidade" name="quantidade" className={inputCls} defaultValue="2">
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="briefing">Pedido (opcional)</label>
            <input
              id="briefing"
              name="briefing"
              placeholder="ex.: dona de pequeno negócio, 40+, fala direto e sem jargão"
              className={inputCls}
            />
          </div>
          <button type="submit" className="mt-auto inline-flex w-fit items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-canvas">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><path d="M18 8v6M15 11h6" /></svg>
            Criar personagens
          </button>
        </form>

        <details className="flex flex-col rounded-xl border border-line bg-panel p-5" open={novo === "1"}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
            <span>
              <span className="block text-sm font-semibold text-ink">Cadastrar na mão</span>
              <span className="mt-0.5 block text-xs text-faint">
                Você digita a ficha de alguém que já existe ou que já tem em mente.
              </span>
            </span>
            <span aria-hidden className="mt-0.5 text-xs text-faint">▾</span>
          </summary>
          <form action={criarNaMao} className="mt-4 flex flex-1 flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Nome</label>
                <input name="nome" className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Arroba</label>
                <input name="arroba" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Idade</label>
                <input name="idade" type="number" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Cidade</label>
                <input name="cidade" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Marca</label>
                <select name="brand_id" className={inputCls} defaultValue="">
                  <option value="">todas as marcas</option>
                  {ativas.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Nicho</label>
                <input name="nicho" className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Aparência</label>
              <textarea name="aparencia" rows={3} className={inputCls} required />
              <p className="mt-1 text-[11px] text-faint">
                Rosto, cabelo, pele, olhos, biotipo, roupa. Quanto mais concreto, mais a pessoa se repete
                igual nas peças.
              </p>
            </div>
            <div>
              <label className={labelCls}>Voz</label>
              <input name="voz" className={inputCls} />
            </div>
            <button type="submit" className="mt-auto inline-flex w-fit items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-canvas">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
              Cadastrar
            </button>
          </form>
        </details>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-faint">
          Nenhum personagem ainda. Crie o primeiro acima.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((i) => (
            <InfluencerCard
              key={i.id}
              i={{
                id: i.id,
                nome: i.nome,
                arroba: i.arroba,
                idade: i.idade,
                cidade: i.cidade,
                nicho: i.nicho,
                bio: i.bio,
                aparencia: i.aparencia,
                voz: i.voz,
                foto_url: i.foto_url,
                ativo: i.ativo,
                marca: i.brand_id ? nomeDaMarca.get(i.brand_id) ?? null : null,
                cor: (i.brand_id ? corDaMarca.get(i.brand_id) : null) ?? "#6a6a72",
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
