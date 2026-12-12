import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrand } from "@/server/brands";
import { exigirMarca } from "@/server/permissoes";
import {
  ANGULOS,
  MAX_ESTILO,
  MAX_POR_PILAR,
  MAX_PERSONAGENS,
  MIN_ESTILO_RECOMENDADO,
  estiloPorPilar,
  listEstilo,
  listPersonagens,
} from "@/server/referencias";
import { pilaresDaMarca } from "@/server/pilares-db";
import { PadraoPorPilar, type BlocoPilar } from "@/components/padrao-por-pilar";
import {
  addEstiloAction,
  addEstiloDoPilarAction,
  anotarEstiloAction,
  removeEstiloAction,
  criarPersonagemForm,
  removePersonagemAction,
  setPersonagemFotoAction,
  removePersonagemFotoAction,
} from "./actions";
import { PageHeader, btnGhost, btnPrimary, inputCls, labelCls } from "@/components/ui";
import { ReferenciaUpload } from "@/components/referencia-upload";

export const dynamic = "force-dynamic";

/**
 * O que costuma importar visualmente em cada tipo de post.
 *
 * Não é enfeite: quem nunca montou um padrão visual olha a tela em branco e não
 * sabe o que uma referência de "Prova" deveria mostrar. A frase não decide nada,
 * só dá o ponto de partida.
 */
const EXEMPLO_DO_PILAR: Record<string, string> = {
  servico: "o produto em foco, espaço livre para o texto explicar, nada competindo com ele",
  prova: "o número grande e legível, ou o rosto de quem deu o depoimento, com aspas à vista",
  bastidor: "cara de foto de celular, luz do ambiente, nada de pose e nada de estúdio",
  noticia: "manchete legível, a fonte citada em algum canto, composição de jornal",
  concorrente: "o recorte comparativo claro, sem citar nome de terceiro na arte",
  portfolio: "a tela ou a peça do produto em destaque, com a marca discreta",
};

export default async function ReferenciasPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await getBrand(slug);
  if (!b) notFound();
  await exigirMarca(b.id, "ver", "referencias");

  const estilo = await listEstilo(b.id);
  const personagens = await listPersonagens(b.id);
  // o padrão visual de cada tipo de post: só os pilares ativos da marca, porque
  // pedir referência de um tipo que ela não publica é trabalho jogado
  const [pilares, porPilar] = await Promise.all([pilaresDaMarca(b.id), estiloPorPilar(b.id)]);
  const blocos: BlocoPilar[] = pilares
    .filter((p) => p.ativo)
    .map((p) => ({
      chave: p.chave,
      nome: p.nome,
      descricao: p.descricao,
      exemplo: EXEMPLO_DO_PILAR[p.chave] ?? "enquadramento, paleta e onde o texto entra",
      refs: (porPilar.get(p.chave) ?? []).map((r) => ({
        id: r.id,
        url: r.url,
        nota: r.nota,
        fonteUrl: r.fonte_url,
      })),
    }));

  return (
    <>
      <PageHeader
        title="Referências visuais"
        subtitle={`${b.nome} · imagens que guiam o estilo e a aparência dos personagens`}
        action={
          <Link href={`/marcas/${slug}`} className={btnGhost}>
            Voltar
          </Link>
        }
      />

      {/* ESTILO: 5 a 10 imagens de referencia */}
      <section className="mb-10 max-w-4xl" aria-labelledby="estilo">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="estilo" className="text-sm font-semibold text-ink">Estilo da marca</h2>
          <span className="text-xs text-dim">{estilo.length} de {MAX_ESTILO} imagens (recomendado: {MIN_ESTILO_RECOMENDADO} a {MAX_ESTILO})</span>
        </div>
        <p className="mb-4 text-xs text-dim">Envie imagens que mostrem o estilo visual que as postagens devem seguir: cores, luz, composição e tipo de imagem.</p>

        {/* P24 opção 1: contador e barra de progresso da seção */}
        <div className="mb-4 h-1.5 overflow-hidden rounded bg-panel2" role="progressbar" aria-label="Imagens de estilo" aria-valuemin={0} aria-valuemax={MAX_ESTILO} aria-valuenow={estilo.length}>
          <div className="h-full rounded bg-info/70" style={{ width: `${(estilo.length / MAX_ESTILO) * 100}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {estilo.map((e) => (
            <div key={e.id} className="relative overflow-hidden rounded-md border border-line bg-panel">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.url} alt="" className="aspect-square w-full object-cover" />
              <form action={removeEstiloAction.bind(null, b.id, slug, e.id)} className="absolute right-1 top-1">
                <button type="submit" className="rounded bg-black/60 px-2 py-0.5 text-[11px] text-white" aria-label="Remover imagem de estilo">
                  Remover
                </button>
              </form>
            </div>
          ))}
        </div>

        {estilo.length < MAX_ESTILO && (
          <div className="mt-4">
            <ReferenciaUpload
              rotulo="Enviar imagens de estilo"
              multiplo
              brandId={b.id}
              aoEnviar={addEstiloAction.bind(null, b.id, slug)}
            />
          </div>
        )}
      </section>

      {/* PADRÃO POR TIPO DE POST: o ajuste fino em cima do estilo geral */}
      <section className="mb-10 max-w-4xl" aria-labelledby="por-tipo">
        <h2 id="por-tipo" className="text-sm font-semibold text-ink">
          Padrão visual de cada tipo de post
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-dim">
          Os tipos não se parecem entre si: uma notícia precisa de manchete legível e cara de
          jornal, um bastidor precisa parecer foto de celular. Com uma pasta só, o gerador recebia a
          média de todos e devolvia peças que não eram nenhum deles direito. O tipo que tiver
          referência própria usa a dele; o que não tiver segue o estilo geral acima.
        </p>
        <p className="mt-2 rounded-md border border-line bg-panel2/60 px-3 py-2 text-[11px] leading-relaxed text-faint">
          A <span className="font-medium text-dim">nota</span> de cada imagem é a parte que chega ao
          gerador, porque o modelo de imagem recebe texto. A imagem fica para você conferir se o
          resultado respeitou. Referência sem nota não guia nada.
        </p>
        <div className="mt-4">
          {blocos.length === 0 ? (
            <p className="rounded-md border border-dashed border-line px-3 py-2.5 text-xs text-faint">
              Esta marca ainda não tem pilares de conteúdo ativos.{" "}
              <Link href={`/marcas/${slug}`} className="text-info hover:underline">
                Defina os pilares na ficha da marca
              </Link>{" "}
              e cada um aparece aqui para ganhar o padrão visual dele.
            </p>
          ) : (
            <PadraoPorPilar
              blocos={blocos}
              brandId={b.id}
              maximo={MAX_POR_PILAR}
              aoEnviar={async (pilar, url) => {
                await addEstiloDoPilarAction(b.id, slug, pilar, url);
              }}
              aoRemover={async (id) => {
                await removeEstiloAction(b.id, slug, id);
              }}
              aoAnotar={async (id, nota, fonteUrl) => {
                await anotarEstiloAction(b.id, slug, id, nota, fonteUrl);
              }}
            />
          )}
        </div>
      </section>

      {/* PERSONAGENS: ficha visual de 8 angulos por pessoa */}
      <section className="max-w-4xl" aria-labelledby="personagens">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="personagens" className="text-sm font-semibold text-ink">Personagens</h2>
          <span className="text-xs text-dim">{personagens.length} de {MAX_PERSONAGENS}</span>
        </div>
        <p className="mb-4 text-xs text-dim">
          Cada personagem tem uma ficha visual com 8 fotos: rosto de frente, dois perfis, rosto 3/4 e o corpo de frente, dois laterais e de costas. Use fotos nítidas, fundo neutro e a mesma luz.
        </p>

        <div className="mb-4 h-1.5 overflow-hidden rounded bg-panel2" role="progressbar" aria-label="Personagens" aria-valuemin={0} aria-valuemax={MAX_PERSONAGENS} aria-valuenow={personagens.length}>
          <div className="h-full rounded bg-info/70" style={{ width: `${(personagens.length / MAX_PERSONAGENS) * 100}%` }} />
        </div>

        {personagens.map((p) => {
          const feitas = ANGULOS.filter((a) => p.fotos[a.id]).length;
          return (
            <div key={p.id} className="mb-6 rounded-lg border border-line bg-panel p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-ink">
                  {p.nome} <span className="text-xs text-dim">· {feitas} de 8 fotos</span>
                </h3>
                <form action={removePersonagemAction.bind(null, b.id, slug, p.id)}>
                  <button type="submit" className={btnGhost}>Remover personagem</button>
                </form>
              </div>

              {/* P24: progresso da ficha; as posições vazias seguem rotuladas */}
              <div className="mb-3 h-1 overflow-hidden rounded bg-panel2">
                <div className="h-full rounded bg-info/70" style={{ width: `${(feitas / ANGULOS.length) * 100}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {ANGULOS.map((a) => {
                  const url = p.fotos[a.id];
                  return (
                    <div key={a.id} className="flex flex-col gap-2">
                      <div className="relative aspect-square overflow-hidden rounded-md border border-line bg-panel2">
                        {url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={url} alt={a.rotulo} className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center p-2 text-center text-[11px] text-faint">{a.rotulo}</span>
                        )}
                      </div>
                      {url ? (
                        <form action={removePersonagemFotoAction.bind(null, b.id, slug, p.id, a.id)}>
                          <button type="submit" className="text-[11px] text-dim hover:text-ink">Remover foto</button>
                        </form>
                      ) : (
                        <ReferenciaUpload
                          rotulo={`Enviar ${a.rotulo.toLowerCase()}`}
                          brandId={b.id}
                          aoEnviar={setPersonagemFotoAction.bind(null, b.id, slug, p.id, a.id)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {personagens.length < MAX_PERSONAGENS && (
          <form action={criarPersonagemForm.bind(null, b.id, slug)} className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <label htmlFor="nome-personagem" className={labelCls}>Novo personagem</label>
              <input id="nome-personagem" name="nome" required maxLength={80} placeholder="ex: Bruno" className={inputCls} />
            </div>
            <button type="submit" className={btnPrimary}>Criar personagem</button>
          </form>
        )}
      </section>
    </>
  );
}
