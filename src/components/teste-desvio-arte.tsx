"use client";

import { useState } from "react";
import Image from "next/image";
import { btnGhost } from "@/components/ui";
import { testarDesvioDaArte } from "@/app/(app)/config/actions";

/**
 * Gera uma imagem pelo desvio, agora, e mostra o resultado.
 *
 * POR QUE UM BOTÃO E NÃO SÓ A CONFIGURAÇÃO
 *
 * O desvio só entra sozinho quando a assinatura fica sem orçamento, que é
 * justamente o dia em que ninguém quer descobrir que a chave estava errada. O
 * caminho inteiro (chave, modelo, cópia no bucket) precisa de um jeito de ser
 * exercitado no dia calmo.
 *
 * A imagem aparece na tela de propósito: "respondeu 200" não diz se a estética
 * presta. Quem está decidindo se aceita uma segunda estética na marca precisa
 * ver uma peça, não um certo verde.
 */
export function TesteDesvioArte({ ligado }: { ligado: boolean }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; texto: string; url?: string } | null>(null);

  async function testar() {
    setBusy(true);
    setRes(null);
    try {
      const r = await testarDesvioDaArte();
      setRes(
        r.ok
          ? { ok: true, texto: `Saiu em ${r.segundos}s por US$ ${r.custo.toFixed(3)} (${r.modelo}).`, url: r.url }
          : { ok: false, texto: r.erro },
      );
    } catch (e) {
      setRes({ ok: false, texto: e instanceof Error ? e.message : "falha no teste" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <button type="button" onClick={testar} disabled={!ligado || busy} className={btnGhost}>
        {busy ? "gerando…" : "Gerar uma imagem de teste"}
      </button>
      {!ligado && (
        <p className="text-[11px] text-faint">
          Ligue o desvio e salve as configurações para poder testar.
        </p>
      )}
      {res && (
        <div className="space-y-2">
          <p className={`text-xs ${res.ok ? "text-ok" : "text-bad"}`}>{res.texto}</p>
          {res.url && (
            <Image
              src={res.url}
              alt="Imagem gerada pelo desvio, para conferir a estética"
              width={160}
              height={160}
              className="rounded-md border border-line"
              unoptimized
            />
          )}
        </div>
      )}
    </div>
  );
}
