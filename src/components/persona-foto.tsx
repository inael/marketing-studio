"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { setPersonaFoto } from "@/app/(app)/time/actions";
import { btnGhost } from "@/components/ui";

async function resize(file: File, max = 512): Promise<{ blob: Blob; name: string }> {
  if (!file.type.startsWith("image/")) return { blob: file, name: file.name };
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return { blob: file, name: file.name };
  const big = Math.max(bmp.width, bmp.height);
  const scale = Math.min(1, max / big);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return { blob: file, name: file.name };
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
  const base = file.name.replace(/\.[^.]+$/, "") || "foto";
  return blob ? { blob, name: `${base}.jpg` } : { blob: file, name: file.name };
}

export type RostoDisponivel = { id: string; nome: string; foto: string };

/**
 * A cara da pessoa do time.
 *
 * Duas formas de dar um rosto, e a segunda é a que faltava: reaproveitar um
 * dos avatares de influencer que a casa já gerou. Eles são rostos consistentes,
 * feitos para esta operação, e um deles vestindo o redator vale mais que um
 * bonequinho de jogo gerado do nome — que é o que aparece quando não há foto
 * nenhuma.
 *
 * Os influencers vêm do banco, não de uma pasta de exemplos: se a lista estiver
 * vazia é porque ninguém foi criado ainda, e a tela diz isso com o caminho para
 * resolver, em vez de mostrar uma fileira de quadrados vazios.
 */
export function PersonaFoto({
  id,
  foto,
  nome,
  rostos = [],
}: {
  id: string;
  foto: string | null;
  nome: string;
  /** os avatares de influencer que já existem, para vestir esta pessoa */
  rostos?: RostoDisponivel[];
}) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(foto);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function usarRosto(rosto: RostoDisponivel) {
    setBusy(true);
    setErr(null);
    try {
      const r = await setPersonaFoto(id, rosto.foto);
      if (!r.ok) throw new Error("faça login de novo");
      setUrl(rosto.foto);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "falha");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const { blob, name } = await resize(f);
      const fd = new FormData();
      fd.append("file", blob, name);
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "falha no upload");
      setUrl(data.url);
      await setPersonaFoto(id, data.url as string);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "falha");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-16 w-16 shrink-0 rounded-full border border-line object-cover" />
        ) : (
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-panel2 text-lg font-semibold text-dim">
            {(nome[0] ?? "?").toUpperCase()}
          </span>
        )}
        <div>
          <button type="button" onClick={() => ref.current?.click()} disabled={busy} className={btnGhost}>
            {busy ? "enviando…" : url ? "Trocar foto" : "Enviar foto"}
          </button>
          <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files)} />
          {err && <p className="mt-1 text-xs text-bad">{err}</p>}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-panel p-3">
        <p className="text-xs font-medium text-ink">Ou use um dos nossos avatares</p>
        {rostos.length === 0 ? (
          <p className="mt-1 text-[11px] text-faint">
            nenhum influencer com foto ainda:{" "}
            <Link href="/influencers" className="text-info hover:underline">
              crie um avatar em Influencers
            </Link>{" "}
            e ele aparece aqui
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-[11px] text-faint">
              os rostos que a casa já gerou. Clique num para vestir {nome.split(" ")[0]}.
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {rostos.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => usarRosto(r)}
                    title={`Usar o rosto de ${r.nome}`}
                    aria-pressed={url === r.foto}
                    className={`block overflow-hidden rounded-full border transition-colors disabled:opacity-50 ${
                      url === r.foto ? "border-ok" : "border-line hover:border-line2"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.foto} alt={r.nome} className="h-12 w-12 object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
