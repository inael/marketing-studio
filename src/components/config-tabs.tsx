import Link from "next/link";

// D47: abas da tela de Configuracoes (Integracoes e Aparencia)
export function ConfigTabs({ atual }: { atual: "integracoes" | "aparencia" }) {
  // faixa única dividida, mesma altura (h-10) da faixa de atalhos logo abaixo
  const tab = (on: boolean) =>
    `inline-flex h-10 w-32 items-center justify-center border-r border-line px-3 text-xs transition-colors last:border-r-0 ${on ? "bg-panel2 text-ink" : "text-dim hover:bg-panel2/60 hover:text-ink"}`;
  return (
    <nav aria-label="Abas de configuração" className="mb-6 flex w-fit max-w-full overflow-hidden rounded-md border border-line">
      <Link href="/config" className={tab(atual === "integracoes")} aria-current={atual === "integracoes" ? "page" : undefined}>
        Integrações
      </Link>
      <Link href="/config/aparencia" className={tab(atual === "aparencia")} aria-current={atual === "aparencia" ? "page" : undefined}>
        Aparência
      </Link>
    </nav>
  );
}
