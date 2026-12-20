import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Entrada do produto (opção 2 · dividida, escolhida no template P01):
// quem já está logado vai direto pro app; visitante vê a apresentação
// e o cartão de acesso da equipe.
export default async function Home() {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (isAuthenticated) redirect("/dashboard");

  return (
    <main className="flex-1 flex flex-col md:flex-row bg-neutral-950 text-neutral-100">
      <section className="flex flex-1 flex-col justify-center px-8 py-16 md:px-20 md:py-0 md:border-r md:border-neutral-800">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">
          IT Booster
        </p>
        {/* logo oficial (só as letras, sem fundo) ao lado do título */}
        <div className="mt-4 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-ms.png" alt="" aria-hidden className="h-12 w-auto shrink-0 md:h-14" />
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
            Marketing Studio
          </h1>
        </div>
        <p className="mt-5 max-w-xl text-neutral-400 leading-relaxed">
          Conteúdo social dos produtos IT Booster, do rascunho à publicação,
          com aprovação da equipe em cada etapa.
        </p>
        <ul className="mt-10 flex flex-col gap-3.5 text-[15px] text-neutral-300">
          <li className="flex items-center gap-3 before:h-2 before:w-2 before:shrink-0 before:rounded-full before:bg-[#ffd400]">
            Agendamento no Instagram e no LinkedIn
          </li>
          <li className="flex items-center gap-3 before:h-2 before:w-2 before:shrink-0 before:rounded-full before:bg-[#ffd400]">
            Geração de texto e imagem com IA
          </li>
          <li className="flex items-center gap-3 before:h-2 before:w-2 before:shrink-0 before:rounded-full before:bg-[#ffd400]">
            Aprovação antes de qualquer publicação
          </li>
        </ul>
      </section>

      <section className="flex flex-1 flex-col items-center justify-center bg-neutral-900/40 px-8 py-16 md:px-16 md:py-0">
        <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-8 md:p-9 text-left">
          <h2 className="text-xl font-semibold">Acesso da equipe</h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-500">
            Entre com a sua conta IT Booster para continuar.
          </p>
          {/* `<a>` e não `<Link>` de propósito: /logto/sign-in é handler de
              autenticação, não página do app. O `<Link>` faria navegação do
              lado do cliente e o fluxo de login precisa de carga completa. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/logto/sign-in"
            className="mt-7 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-950 transition-colors hover:bg-neutral-300"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
            </svg>
            Entrar
          </a>
          <p className="mt-5 text-center text-xs leading-relaxed text-neutral-600">
            Acesso restrito à equipe IT Booster. Problemas para entrar? Fale
            com o administrador.
          </p>
        </div>
      </section>
    </main>
  );
}
