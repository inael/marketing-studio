import Link from "next/link";
import { getSettings } from "@/server/settings";
import { cicloDeSettings, horaLocal, janelasDoDia, marcosDaJanela } from "@/server/ciclo";
import { ETAPAS, ROTULO_ETAPA } from "@/server/etapas";
import { modoDoGestor } from "@/server/gestor-modo";
import { PostosDoGestor } from "@/components/postos-do-gestor";
import { PISO_SALDO_PADRAO, TETO_CREDITOS_PADRAO, TETO_OR_DIA_PADRAO } from "@/server/arte-orcamento";
import { MODELO_OR_PADRAO } from "@/server/imagem-openrouter";
import { TesteDesvioArte } from "@/components/teste-desvio-arte";
import { ConfigTabs } from "@/components/config-tabs";
import { ConfigAbas } from "@/components/config-abas";
import { listPosts } from "@/server/posts";
import { IaFuncoes } from "@/components/ia-funcoes";
import { Cofre } from "@/components/cofre";
import { saveConfig } from "./actions";
import { TwitterConnect } from "@/components/twitter-connect";
import { twitterConnected } from "@/server/signals";
import { listAllBrands, avatarOf } from "@/server/brands";
import { contaDaMarca } from "@/server/planner";
import {
  PageHeader,
  SectionHead,
  ConnBadge,
  BrandDot,
  type ConnState,
  btnPrimary,
  inputCls,
  labelCls,
} from "@/components/ui";

export const dynamic = "force-dynamic";

function SecretHint({ set }: { set: boolean }) {
  return set ? (
    <span className="text-xs text-ok">configurado, deixe em branco pra manter</span>
  ) : (
    <span className="text-xs text-faint">não configurado</span>
  );
}

/** ok quando tem tudo, partial quando tem parte, off quando não tem nada. */
function stateOf(parts: boolean[]): ConnState {
  if (parts.every(Boolean)) return "ok";
  return parts.some(Boolean) ? "partial" : "off";
}

// ícone de cada integração no painel de status
function iconeStatus(ancora: string) {
  const traco = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "aria-hidden": true, className: "h-4 w-4", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (ancora === "ia-texto") return <svg {...traco}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" /></svg>;
  if (ancora === "higgsfield") return <svg {...traco}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m20.5 16-5-5-7.5 7.5" /></svg>;
  if (ancora === "elevenlabs") return <svg {...traco}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
  if (ancora === "twitter") return <svg {...traco}><path d="M4 4l16 16M20 4 4 20" /></svg>;
  if (ancora === "automacao") return <svg {...traco}><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z" /></svg>;
  return <svg {...traco}><path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10.5a4.5 4.5 0 0 0-6.4 0l-2.6 2.6a4.5 4.5 0 0 0 6.4 6.4l1-1" /></svg>;
}

export default async function ConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const [{ ok }, s, twConn, brands, todosPosts] = await Promise.all([
    searchParams,
    getSettings(),
    twitterConnected(),
    listAllBrands(),
    listPosts(),
  ]);
  const provider = s.ai_provider || "usetokia";
  // o posto do gestor, lido com o mesmo compatibilizador do quadro: workspace
  // que vinha da chave booleana antiga não pode acordar com ela desligada
  const modoGestor = modoDoGestor(s);

  const ciclo = cicloDeSettings(s);
  // mostra os horários resultantes usando o primeiro turno como exemplo
  const janelaCfg = janelasDoDia(ciclo)[0] ?? null;
  const marcosCfg = janelaCfg ? marcosDaJanela(ciclo, janelaCfg) : null;
  const somaEtapas = ETAPAS.reduce((n, e) => n + (ciclo.minutosPorEtapa[e] ?? 0), 0);

  const tokiaState = stateOf([Boolean(s.usetokia_base_url), Boolean(s.usetokia_api_key)]);
  const litellmState = stateOf([Boolean(s.litellm_base_url), Boolean(s.litellm_api_key)]);
  const aiState = provider === "litellm" ? litellmState : tokiaState;
  const higgsState = stateOf([Boolean(s.higgsfield_api_key), Boolean(s.higgsfield_api_secret)]);
  const elevenState: ConnState = s.elevenlabs_api_key ? "ok" : "off";
  const twState: ConnState = twConn === true ? "ok" : twConn === false ? "partial" : "off";
  const twLabel =
    twConn === true ? "Conectado" : twConn === false ? "Falta conectar a conta" : "Serviço indisponível";
  const autoState: ConnState =
    s.automacao_ativa === "on" && s.automacao_gestor === "on"
      ? "ok"
      : s.automacao_ativa === "on" || s.automacao_gestor === "on"
        ? "partial"
        : "off";
  const autoLabel =
    autoState === "ok" ? "Tudo ligado" : autoState === "partial" ? "Parcial" : "Desligada";

  const contas = brands
    .filter((b) => b.ativo)
    .map((b) => ({
      slug: b.slug,
      nome: b.nome,
      cor: b.cor_principal,
      picture: avatarOf(b),
      ig: Boolean(contaDaMarca(b)),
      linkedin: Boolean(b.linkedin_org_id),
    }));
  const igOn = contas.filter((c) => c.ig).length;
  const liOn = contas.filter((c) => c.linkedin).length;

  return (
    <>
      <PageHeader
        title="Configurações"
        subtitle="Integrações de IA e credenciais do estúdio"
      />
      <ConfigTabs atual="integracoes" />
      {/* M25: as secoes comuns em lista, para ir direto */}
      {/* faixa dividida, mesma altura e estilo das abas acima */}
      <nav aria-label="Seções de configuração" className="mb-6 flex w-fit max-w-full flex-wrap overflow-hidden rounded-md border border-line text-xs">
        {[
          { href: "/marcas", label: `Marcas · ${brands.length}` },
          { href: "/time", label: "Time" },
          { href: "#ia-texto", label: "Provedores de IA" },
          { href: "#cofre", label: "Cofre" },
          { href: "/config/aparencia", label: "Aparência" },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="inline-flex h-10 w-32 items-center justify-center border-r border-line px-3 text-dim transition-colors last:border-r-0 hover:bg-panel2/60 hover:text-ink"
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Panorama: o que já está no ar, num relance */}
      <section className="mb-8 w-full rounded-lg border border-line bg-panel/50 p-5">
        <h2 className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-panel2 text-warn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0V7zM12 16v5" /></svg>
          </span>
          Status das integrações
        </h2>
        <p className="mt-1 text-xs text-dim">
          Resumo do que já está ativo. Cada item abaixo repete o selo na sua seção.
        </p>
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {/* M25: o que esta com problema vem primeiro */}
          {[
            { label: provider === "litellm" ? "IA de texto (LiteLLM)" : "IA de texto (UseTokia)", state: aiState, impacto: "sem IA de texto, sugestões e legendas não são geradas", ancora: "ia-texto" },
            { label: "Higgsfield (imagem)", state: higgsState, impacto: "sem Higgsfield, a geração de imagem e vídeo fica parada", ancora: "higgsfield" },
            { label: "ElevenLabs (narração)", state: elevenState, impacto: "sem ElevenLabs, a narração dos roteiros não sai", ancora: "elevenlabs" },
            { label: "Twitter/X (sugestões)", state: twState, badge: twLabel, impacto: "sem X conectado, as sugestões de Twitter ficam vazias", ancora: "twitter" },
            { label: "Automação", state: autoState, badge: autoLabel, impacto: "com o piloto automático desligado, posts não saem sozinhos", ancora: "automacao" },
            {
              label: "Contas das marcas",
              state: stateOf([igOn > 0, liOn > 0]),
              badge: `${igOn} Instagram · ${liOn} LinkedIn`,
              impacto: `${todosPosts.filter((p) => !p.deleted_at && (p.status === "failed" || p.status === "scheduled" || p.status === "approved")).length} post(s) parados: sem conta conectada, nada publica`,
              ancora: "contas",
            },
          ].sort((a, b) => Number(a.state === "ok") - Number(b.state === "ok")).map((row) => (
            <li
              key={row.label}
              className="flex min-h-[6.5rem] min-w-0 flex-col gap-2 rounded-lg border border-line bg-panel2/60 p-3.5"
            >
              {/* mesmo padrão em todos os cards: título à esquerda, selo à direita, descrição embaixo */}
              <span className="flex min-w-0 items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-panel text-dim">
                    {iconeStatus(row.ancora)}
                  </span>
                  <span className="truncate text-sm font-medium text-ink">{row.label}</span>
                </span>
                <span className="shrink-0"><ConnBadge state={row.state} label={row.badge} className="w-52 justify-center" /></span>
              </span>
              <span className={`block min-h-[2.5rem] text-xs leading-snug ${row.state === "ok" ? "text-dim" : "text-warn"}`}>
                {row.state === "ok" ? "Funcionando, sem pendência." : (
                  <>
                    {row.impacto} ·{" "}
                    <a href={`#${row.ancora}`} className="text-info hover:underline">destravar →</a>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {ok && (
        <p className="mb-6 rounded-md border border-ok/30 bg-ok/5 px-3 py-2 text-sm text-ok">
          Configurações salvas.
        </p>
      )}

      {/* P20: status no topo, seções em abas; o Salvar fica na barra do rodapé */}
      <form action={saveConfig} className="w-full">
        <ConfigAbas
          paineis={[
            {
              id: "ia",
              label: "IA e imagem",
              ancoras: ["ia-texto", "higgsfield", "elevenlabs"],
              ok: aiState === "ok" && higgsState === "ok" && elevenState === "ok",
              conteudo: (
                <>
        <IaFuncoes provider={provider} usetokiaOk={tokiaState === "ok"} litellmOk={litellmState === "ok"} />
        {/* IA de texto */}
        <section id="ia-texto" className="space-y-5 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="IA de texto (legenda)"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" /></svg>}
            hint="Provedor OpenAI-compatível usado pra gerar/reescrever legendas com o tom de voz da marca."
            state={aiState}
          />

          <div className="flex gap-3">
            {[
              { v: "usetokia", label: "UseTokia" },
              { v: "litellm", label: "LiteLLM" },
            ].map((p) => (
              <label
                key={p.v}
                className="flex flex-1 cursor-pointer items-center gap-2 rounded-md border border-line bg-panel2 px-3 py-2 text-sm text-dim has-[:checked]:border-line2 has-[:checked]:text-ink"
              >
                <input
                  type="radio"
                  name="ai_provider"
                  value={p.v}
                  defaultChecked={provider === p.v}
                  className="accent-ink"
                />
                <span className="flex-1">{p.label}</span>
                {provider === p.v && <span className="text-[10px] text-faint">em uso</span>}
              </label>
            ))}
          </div>

          <div className="space-y-4 rounded-md border border-line p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-faint">UseTokia</span>
              <ConnBadge state={tokiaState} label={tokiaState === "ok" ? "Credenciais ok" : undefined} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="usetokia_base_url">Base URL</label>
                <input id="usetokia_base_url" name="usetokia_base_url" defaultValue={s.usetokia_base_url ?? ""} placeholder="https://api.usetokia.com/v1" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="usetokia_model">Modelo</label>
                <input id="usetokia_model" name="usetokia_model" defaultValue={s.usetokia_model ?? ""} placeholder="claude-sonnet-4-6" className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="usetokia_api_key">API key</label>
              <input id="usetokia_api_key" name="usetokia_api_key" type="password" autoComplete="off" placeholder="sk-…" className={`${inputCls} font-mono`} />
              <div className="mt-1"><SecretHint set={Boolean(s.usetokia_api_key)} /></div>
            </div>
          </div>

          <div className="space-y-4 rounded-md border border-line p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-faint">LiteLLM</span>
              <ConnBadge state={litellmState} label={litellmState === "ok" ? "Credenciais ok" : undefined} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="litellm_base_url">Base URL</label>
                <input id="litellm_base_url" name="litellm_base_url" defaultValue={s.litellm_base_url ?? ""} placeholder="https://litellm.itbooster.com.br/v1" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="litellm_model">Modelo</label>
                <input id="litellm_model" name="litellm_model" defaultValue={s.litellm_model ?? ""} placeholder="claude-sonnet-4-6" className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="litellm_api_key">API key</label>
              <input id="litellm_api_key" name="litellm_api_key" type="password" autoComplete="off" placeholder="sk-…" className={`${inputCls} font-mono`} />
              <div className="mt-1"><SecretHint set={Boolean(s.litellm_api_key)} /></div>
            </div>
          </div>
        </section>

        {/* Higgsfield */}
        <section id="higgsfield" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="Higgsfield (imagem)"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m20.5 16-5-5-7.5 7.5" /></svg>}
            hint={
              <>
                Gera imagens dos posts. A Higgsfield autentica com{" "}
                <span className="font-mono">key</span> + <span className="font-mono">secret</span>.
              </>
            }
            state={higgsState}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="higgsfield_api_key">API key</label>
              <input id="higgsfield_api_key" name="higgsfield_api_key" type="password" autoComplete="off" placeholder="key…" className={`${inputCls} font-mono`} />
              <div className="mt-1"><SecretHint set={Boolean(s.higgsfield_api_key)} /></div>
            </div>
            <div>
              <label className={labelCls} htmlFor="higgsfield_api_secret">API secret</label>
              <input id="higgsfield_api_secret" name="higgsfield_api_secret" type="password" autoComplete="off" placeholder="secret…" className={`${inputCls} font-mono`} />
              <div className="mt-1"><SecretHint set={Boolean(s.higgsfield_api_secret)} /></div>
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="higgsfield_model">Modelo</label>
            <input id="higgsfield_model" name="higgsfield_model" defaultValue={s.higgsfield_model ?? ""} placeholder="higgsfield-ai/soul/standard" className={`${inputCls} font-mono`} />
          </div>

          {/* Limites e desvio. Moram aqui, e não numa seção própria, porque a
              pergunta é a mesma: de onde sai a imagem e até onde pode gastar. */}
          <div className="space-y-4 rounded-md border border-line p-4">
            <div>
              <p className="text-sm font-medium text-ink">Quanto a automação pode gastar em arte</p>
              <p className="mt-1 text-xs text-dim">
                O piso é o saldo em que ela para de encostar na assinatura, para o crédito do mês não
                acabar no robô. O teto é o máximo por dia. Hoje a assinatura tem pouco crédito, e é o
                piso que está segurando a geração.
              </p>
            </div>
            <label className="flex items-start gap-2 text-xs text-dim">
              <input type="checkbox" name="arte_automatica" defaultChecked={s.arte_automatica === "on"} className="mt-0.5 accent-ink" />
              <span>
                <span className="font-medium text-ink">Gerar arte sozinha</span>
                <br />
                desligada, os rascunhos nascem só com texto e esperam você desenhar.
              </span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="arte_teto_creditos">Teto por dia (créditos)</label>
                <input id="arte_teto_creditos" name="arte_teto_creditos" type="number" min={0} max={10000} defaultValue={s.arte_teto_creditos ?? TETO_CREDITOS_PADRAO} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="arte_piso_saldo">Piso do saldo (créditos)</label>
                <input id="arte_piso_saldo" name="arte_piso_saldo" type="number" min={0} max={100000} defaultValue={s.arte_piso_saldo ?? PISO_SALDO_PADRAO} className={inputCls} />
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <p className="text-sm font-medium text-ink">Desvio quando a assinatura não puder</p>
              <p className="mt-1 text-xs text-dim">
                Com a assinatura abaixo do piso, a arte pode sair pelo OpenRouter em vez de não sair.
                Dois avisos honestos: a estética não é idêntica à da Higgsfield, e peça com personagem
                treinado (Soul) NÃO usa o desvio, porque lá o rosto sairia só parecido. No máximo{" "}
                {TETO_OR_DIA_PADRAO} imagens por dia.
              </p>
              <label className="mt-3 flex items-start gap-2 text-xs text-dim">
                <input type="checkbox" name="openrouter_arte" defaultChecked={s.openrouter_arte === "on"} className="mt-0.5 accent-ink" />
                <span>
                  <span className="font-medium text-ink">Usar o OpenRouter quando faltar crédito</span>
                  <br />
                  desligado, a geração falha e diz por quê, que é o comportamento antigo.
                </span>
              </label>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="openrouter_api_key">Chave do OpenRouter</label>
                  <input id="openrouter_api_key" name="openrouter_api_key" type="password" autoComplete="off" placeholder="sk-or-v1-…" className={`${inputCls} font-mono`} />
                  <div className="mt-1"><SecretHint set={Boolean(s.openrouter_api_key)} /></div>
                </div>
                <div>
                  <label className={labelCls} htmlFor="openrouter_imagem_modelo">Modelo de imagem</label>
                  <input id="openrouter_imagem_modelo" name="openrouter_imagem_modelo" defaultValue={s.openrouter_imagem_modelo ?? ""} placeholder={MODELO_OR_PADRAO} className={`${inputCls} font-mono`} />
                </div>
              </div>
              <TesteDesvioArte ligado={s.openrouter_arte === "on" && Boolean(s.openrouter_api_key)} />
            </div>
          </div>
        </section>

        {/* ElevenLabs */}
        <section id="elevenlabs" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="ElevenLabs (narração)"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>}
            hint="API key e voz padrão pra narrar reels e vídeos quando precisar."
            state={elevenState}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="elevenlabs_api_key">API key</label>
              <input id="elevenlabs_api_key" name="elevenlabs_api_key" type="password" autoComplete="off" placeholder="sk_…" className={`${inputCls} font-mono`} />
              <div className="mt-1"><SecretHint set={Boolean(s.elevenlabs_api_key)} /></div>
            </div>
            <div>
              <label className={labelCls} htmlFor="elevenlabs_voice_id">Voice ID <span className="text-faint">(opcional)</span></label>
              <input id="elevenlabs_voice_id" name="elevenlabs_voice_id" defaultValue={s.elevenlabs_voice_id ?? ""} placeholder="21m00Tcm4TlvDq8ikWAM" className={`${inputCls} font-mono`} />
            </div>
          </div>
        </section>

                </>
              ),
            },
            {
              id: "redes",
              label: "Redes e contas",
              ancoras: ["twitter", "contas"],
              ok: twState === "ok" && stateOf([igOn > 0, liOn > 0]) === "ok",
              conteudo: (
                <>
        {/* Twitter/X (scraper self-host) */}
        <section id="twitter" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="Twitter/X (fonte de sugestões)"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l16 16M20 4 4 20" /></svg>}
            hint={
              <>
                Login de uma conta X pro scraper self-host puxar trends e tweets do nicho.{" "}
                <span className="text-warn">Use uma conta dedicada/queimada</span>, scraping pode
                bloquear a conta. A senha é write-only e só é usada no login (depois vale por cookies).
              </>
            }
            state={twState}
            badgeLabel={twLabel}
          />
          {twConn === false && (
            <p className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn">
              O microserviço está no ar, mas nenhuma conta do X está conectada. As sugestões já usam
              o Google Trends BR; conectar a conta adiciona os trending topics e tweets do próprio X.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="twitter_username">Usuário</label>
              <input id="twitter_username" name="twitter_username" defaultValue={s.twitter_username ?? ""} placeholder="ex: minhaconta" autoComplete="off" className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="twitter_email">Email da conta</label>
              <input id="twitter_email" name="twitter_email" defaultValue={s.twitter_email ?? ""} placeholder="email@exemplo.com" autoComplete="off" className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="twitter_password">Senha</label>
            <input id="twitter_password" name="twitter_password" type="password" autoComplete="new-password" placeholder="••••••••" className={`${inputCls} font-mono`} />
            <div className="mt-1"><SecretHint set={Boolean(s.twitter_password)} /></div>
          </div>
          <div className="border-t border-line pt-3">
            <div className="mb-1.5 text-xs font-medium text-dim">Conectar (login + código do email)</div>
            <TwitterConnect />
          </div>
        </section>

      {/* Contas das marcas, read-only aqui; conecta na página da marca */}
      <section id="contas" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
        <SectionHead
          title="Contas conectadas das marcas"
          icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10.5a4.5 4.5 0 0 0-6.4 0l-2.6 2.6a4.5 4.5 0 0 0 6.4 6.4l1-1" /></svg>}
          hint="Instagram e LinkedIn são conectados por marca. Aqui só mostramos o estado; para conectar, abra a marca."
          state={stateOf([igOn > 0, liOn > 0])}
          badgeLabel={`${igOn} Instagram · ${liOn} LinkedIn`}
        />
        {contas.length === 0 ? (
          <p className="text-xs text-faint">
            Nenhuma marca ativa ainda.{" "}
            <Link href="/marcas" className="text-dim underline underline-offset-2 hover:text-ink">
              Criar a primeira marca
            </Link>
            .
          </p>
        ) : (
          <ul className="space-y-2">
            {contas.map((c) => (
              <li
                key={c.slug}
                className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-panel2/60 px-3 py-2.5"
              >
                {c.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.picture} alt="" referrerPolicy="no-referrer" className="h-7 w-7 shrink-0 rounded-full object-cover" />
                ) : (
                  <BrandDot color={c.cor} size={14} />
                )}
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{c.nome}</span>
                <ConnBadge state={c.ig ? "ok" : "off"} label={c.ig ? "Instagram" : "Instagram off"} />
                <ConnBadge state={c.linkedin ? "ok" : "off"} label={c.linkedin ? "LinkedIn" : "LinkedIn off"} />
                <Link
                  href={`/marcas/${c.slug}/conectar`}
                  className="text-xs text-dim underline underline-offset-2 transition-colors hover:text-ink"
                >
                  {c.ig && c.linkedin ? "Gerenciar" : "Conectar"}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
                </>
              ),
            },
            {
              id: "ciclo",
              label: "Ciclo e automação",
              ancoras: ["ciclo", "automacao"],
              ok: ciclo.ativo && autoState === "ok",
              conteudo: (
                <>
        {/* Automação */}
        <section id="ciclo" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="Ciclo diário de publicação"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>}
            hint="A janela em que o dia inteiro nasce e vai pro ar. O quadro de Workflow mostra essa contagem regressiva em cada departamento."
            state={ciclo.ativo ? "ok" : "off"}
            badgeLabel={
              ciclo.ativo
                ? `${ciclo.horarios.length}x por dia · ${ciclo.duracaoMin} min`
                : "desligado"
            }
          />

          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-panel2 p-4 has-[:checked]:border-line2">
            <input type="checkbox" name="ciclo_ativo" defaultChecked={ciclo.ativo} className="mt-0.5 accent-ink" />
            <span>
              <span className="block text-sm text-ink">Trabalhar por ciclo diário</span>
              <span className="mt-0.5 block text-xs text-dim">
                Com o ciclo ligado, cada etapa tem um horário fixo do dia para fechar, e o quadro
                mostra quanto falta. Desligado, o quadro funciona igual, só não cobra prazo.
              </span>
            </span>
          </label>

          <div>
            <label className={labelCls} htmlFor="ciclo_horarios">Horários de abertura</label>
            <input
              id="ciclo_horarios"
              name="ciclo_horarios"
              defaultValue={ciclo.horarios.join(", ")}
              placeholder="08:00, 14:00, 19:00"
              className={inputCls}
            />
            <p className="mt-1.5 text-xs text-dim">
              Um ou vários, separados por vírgula. Cada um abre um ciclo completo do mesmo tamanho.
              Hoje: <strong className="text-ink">{ciclo.horarios.join(" · ")}</strong>. Fora desses
              horários dá para abrir um ciclo avulso pelo botão no quadro de Workflow.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls} htmlFor="ciclo_duracao_min">Duração (minutos)</label>
              <input id="ciclo_duracao_min" name="ciclo_duracao_min" type="number" min={5} max={1440} step={5} defaultValue={ciclo.duracaoMin} className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="ciclo_posts_por_ciclo">Posts por ciclo, por marca</label>
              <input id="ciclo_posts_por_ciclo" name="ciclo_posts_por_ciclo" type="number" min={1} max={20} defaultValue={ciclo.postsPorCiclo} className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="ciclo_timezone">Fuso</label>
              <input id="ciclo_timezone" name="ciclo_timezone" defaultValue={ciclo.timezone} placeholder="America/Sao_Paulo" className={inputCls} />
            </div>
          </div>

          <div className="rounded-md border border-line p-4">
            <p className="text-sm font-medium text-ink">Quanto tempo cada post tem em cada etapa</p>
            <p className="mt-1 text-xs text-dim">
              O relógio é de cada card e começa quando ELE chega na etapa: um post que entra na
              redação às 08:19 tem os mesmos minutos que o que entrou às 08:00. Vencido o tempo e
              sem ninguém ter decidido, o gestor por IA assume, se a chave abaixo estiver ligada.
              A coluna da direita é só uma referência de como ficaria no turno das {ciclo.horarios[0] ?? "08:00"}.
            </p>

            {/* Três postos, não um interruptor: a posição do meio não é "meio
                ligado", é outro trabalho. A varredura é a mesma, o que muda é
                se ela age ou se ela escreve. */}
            <fieldset className="mt-3 rounded-md border border-line bg-panel2/60 p-3">
              <legend className="px-1 text-xs font-medium text-ink">
                O que o gestor por IA faz quando o tempo do card acaba
              </legend>
              <p className="mt-1 text-[11px] text-faint">
                A varredura roda a cada 15 minutos, então nada sai antes disso. O posto também pode
                ser trocado direto no quadro, ao lado do retrato dele.
              </p>
              <div className="mt-2 space-y-2">
                {[
                  {
                    v: "off",
                    t: "Desligado",
                    d: "ninguém decide por você: o card fica parado e aparece atrasado no quadro.",
                  },
                  {
                    v: "consultor",
                    t: "Consultor",
                    d: "ele analisa o card, escreve o que faria e por que, e espera você aceitar ou recusar. O parecer aparece dentro do card. Cada parecer é uma chamada de IA, no máximo 8 por varredura.",
                  },
                  {
                    v: "auto",
                    t: "Automático",
                    d: "ele decide sozinho. Só aprova e avança, nunca reprova: devolver exige uma orientação escrita, e um motivo inventado pela máquina não ajudaria ninguém a corrigir.",
                  },
                ].map((o) => (
                  <label key={o.v} className="flex items-start gap-2 text-xs text-dim">
                    <input
                      type="radio"
                      name="gestor_modo"
                      value={o.v}
                      defaultChecked={modoGestor === o.v}
                      className="mt-0.5 accent-ink"
                    />
                    <span>
                      <span className="font-medium text-ink">{o.t}</span>
                      <br />
                      {o.d}
                    </span>
                  </label>
                ))}
              </div>
              <PostosDoGestor settings={s} />
            </fieldset>
            <ul className="mt-3 space-y-2">
              {ETAPAS.map((e) => (
                <li key={e} className="flex items-center gap-3">
                  <label className="min-w-0 flex-1 truncate text-xs text-dim" htmlFor={`ciclo_min_${e}`}>
                    {ROTULO_ETAPA[e]}
                  </label>
                  <input
                    id={`ciclo_min_${e}`}
                    name={`ciclo_min_${e}`}
                    type="number"
                    min={0}
                    max={1440}
                    defaultValue={ciclo.minutosPorEtapa[e]}
                    aria-label={`Minutos da etapa ${ROTULO_ETAPA[e]}`}
                    className="w-20 rounded-md border border-line bg-panel px-2 py-1.5 text-right text-sm text-ink focus:outline-none focus:ring-2 focus:ring-line2"
                  />
                  <span className="w-14 text-right font-mono text-xs text-faint">
                    {marcosCfg ? horaLocal(marcosCfg[e], ciclo.timezone) : "--:--"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-xs text-dim">
              Soma das etapas: <strong className="text-ink">{somaEtapas} min</strong>
              {somaEtapas !== ciclo.duracaoMin && (
                <> — diferente da duração ({ciclo.duracaoMin} min), então são reescalados na proporção.</>
              )}
            </p>
          </div>
        </section>

        <section id="automacao" className="space-y-4 rounded-lg border border-line bg-panel/50 p-6">
          <SectionHead
            title="Automação (piloto automático)"
            icone={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden className="h-4 w-4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z" /></svg>}
            hint="Deixe o time trabalhar sozinho. Você mantém o controle: nada é publicado sem que você ligue explicitamente o gestor."
            state={autoState}
            badgeLabel={autoLabel}
          />
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-panel2 p-4 has-[:checked]:border-line2">
            <input type="checkbox" name="automacao_ativa" defaultChecked={s.automacao_ativa === "on"} className="mt-0.5 accent-ink" />
            <span>
              <span className="block text-sm text-ink">Sugestões automáticas toda manhã (8h)</span>
              <span className="mt-0.5 block text-xs text-dim">
                Todo dia às 8h o time gera até 3 rascunhos por marca (com base em notícias e
                concorrentes). Você abre Posts e só aprova. Não publica nada sozinho.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-panel2 p-4 has-[:checked]:border-line2">
            <input type="checkbox" name="automacao_gestor" defaultChecked={s.automacao_gestor === "on"} className="mt-0.5 accent-ink" />
            <span>
              <span className="block text-sm text-ink">Gestor aprova e publica sozinho (9h)</span>
              <span className="mt-0.5 block text-xs text-dim">
                Se às 9h você ainda não aprovou, o gestor escolhe o melhor rascunho do dia
                <strong> que já tenha imagem</strong> e publica. Rascunhos sem imagem ficam esperando
                você. Exige as “Sugestões automáticas” ligadas.
              </span>
            </span>
          </label>
        </section>

                </>
              ),
            },
          ]}
        />

        <div className="sticky bottom-0 z-10 mt-8 flex items-center justify-between gap-3 border-t border-line bg-canvas/95 px-1 py-3 backdrop-blur">
          <span className="text-xs text-dim">Mudanças só valem depois de salvar.</span>
          <button type="submit" className={btnPrimary}>
            Salvar configurações
          </button>
        </div>
      </form>

      <Cofre marcas={brands.filter((b) => b.ativo).map((b) => ({ slug: b.slug, nome: b.nome }))} settings={s} />
    </>
  );
}
