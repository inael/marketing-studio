import Link from "next/link";
import type { Publicavel } from "@/server/publicavel";

/**
 * O aviso de que esta marca não recebe geração automática, e por quê.
 *
 * Cumpre a spec R2.3 e R2.4: a trava protege crédito gasto sem ninguém
 * olhando, então a pessoa que ESTÁ olhando precisa saber que ela existe, o que
 * falta, e que pode gerar mesmo assim. Trava silenciosa vira bug aos olhos de
 * quem usa.
 */
export function AvisoPublicavel({
  pode,
  slug,
  marca,
}: {
  pode: Publicavel;
  slug: string;
  marca: string;
}) {
  if (pode.ok) return null;

  return (
    <section
      role="status"
      className="rounded-xl border border-warn/40 bg-warn/10 p-4"
      aria-label={`${marca} não recebe geração automática`}
    >
      <h2 className="text-sm font-semibold text-warn">
        Esta marca não recebe geração automática
      </h2>
      <p className="mt-1 text-[11px] leading-relaxed text-dim">
        O autopilot e os agentes não escrevem nem geram imagem para ela enquanto faltar o de
        baixo. É de propósito: evita gastar crédito de IA em post que não teria por onde sair.
        Você ainda pode criar e gerar à mão.
      </p>
      <ul className="mt-2 space-y-1">
        {pode.faltando.map((f) => (
          <li key={f.chave} className="flex items-start gap-1.5 text-[11px] leading-snug text-ink">
            <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn" />
            {f.texto}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/marcas/${slug}#ig-fields`}
          className="inline-flex min-h-8 items-center rounded-lg border border-line px-3 text-[12px] text-dim transition-colors hover:border-line2 hover:text-ink"
        >
          Conectar conta
        </Link>
        <Link
          href={`/marcas/${slug}#horarios`}
          className="inline-flex min-h-8 items-center rounded-lg border border-line px-3 text-[12px] text-dim transition-colors hover:border-line2 hover:text-ink"
        >
          Definir horários
        </Link>
      </div>
    </section>
  );
}
