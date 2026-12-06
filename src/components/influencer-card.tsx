"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { gerarRetrato, removerInfluencer, salvarInfluencer } from "@/app/(app)/influencers/actions";
import { inputCls, labelCls, btnGhost } from "@/components/ui";

export type InfluencerView = {
  id: string;
  nome: string;
  arroba: string | null;
  idade: number | null;
  cidade: string | null;
  nicho: string | null;
  bio: string | null;
  aparencia: string;
  voz: string | null;
  foto_url: string | null;
  ativo: boolean;
  marca: string | null;
  cor: string;
};

export function InfluencerCard({ i }: { i: InfluencerView }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, startGerar] = useTransition();

  function retrato() {
    setErro(null);
    startGerar(async () => {
      const r = await gerarRetrato(i.id);
      if (!r.ok) setErro(r.error ?? "não deu");
      else router.refresh();
    });
  }

  if (editando) {
    return (
      <form
        action={salvarInfluencer.bind(null, i.id)}
        className="space-y-3 rounded-xl border border-line2 bg-panel p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Nome</label>
            <input name="nome" defaultValue={i.nome} className={inputCls} required />
          </div>
          <div>
            <label className={labelCls}>Arroba</label>
            <input name="arroba" defaultValue={i.arroba ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Idade</label>
            <input name="idade" type="number" defaultValue={i.idade ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Cidade</label>
            <input name="cidade" defaultValue={i.cidade ?? ""} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Nicho</label>
            <input name="nicho" defaultValue={i.nicho ?? ""} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Bio</label>
            <textarea name="bio" defaultValue={i.bio ?? ""} rows={2} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Aparência (vai em todo prompt)</label>
            <textarea name="aparencia" defaultValue={i.aparencia} rows={4} className={inputCls} required />
            <p className="mt-1 text-[11px] text-faint">
              Traços concretos: rosto, cabelo, pele, olhos, biotipo, roupa. Adjetivo vago faz o rosto mudar a
              cada post.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Voz (como fala em vídeo)</label>
            <input name="voz" defaultValue={i.voz ?? ""} className={inputCls} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-dim">
          <input type="checkbox" name="ativo" defaultChecked={i.ativo} className="h-4 w-4" />
          ativo
        </label>
        <div className="flex gap-2">
          <button type="submit" className="rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-canvas">
            Salvar
          </button>
          <button type="button" onClick={() => setEditando(false)} className={btnGhost}>
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={`rounded-xl border bg-panel p-4 ${i.ativo ? "border-line" : "border-line opacity-60"}`}>
      <div className="flex items-start gap-3">
        <Avatar src={i.foto_url} nome={i.nome} cor={i.cor} size={56} className="border border-line" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-semibold text-ink">{i.nome}</span>
            {i.arroba && <span className="font-mono text-[11px] text-faint">@{i.arroba}</span>}
            {!i.ativo && <span className="text-[10px] text-faint">(inativo)</span>}
          </div>
          <div className="mt-0.5 text-[11px] text-faint">
            {[i.idade ? `${i.idade} anos` : null, i.cidade, i.nicho].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-1 text-[11px] text-dim">{i.marca ? `exclusiva de ${i.marca}` : "todas as marcas"}</div>
        </div>
      </div>

      {i.bio && <p className="mt-3 text-xs leading-relaxed text-dim">{i.bio}</p>}
      <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-faint" title={i.aparencia}>
        <span className="font-medium">Aparência:</span> {i.aparencia}
      </p>
      {i.voz && (
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          <span className="font-medium">Voz:</span> {i.voz}
        </p>
      )}

      {erro && (
        <p role="alert" className="mt-2 text-[11px] text-bad">
          {erro}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={retrato} disabled={gerando} className={btnGhost}>
          {gerando ? "gerando…" : i.foto_url ? "Refazer retrato" : "Gerar retrato"}
        </button>
        <button type="button" onClick={() => setEditando(true)} className={btnGhost}>
          Editar
        </button>
        <form action={removerInfluencer.bind(null, i.id)}>
          <button
            type="submit"
            className="inline-flex min-h-10 items-center rounded-lg border border-line px-3.5 text-sm text-faint transition-colors hover:border-bad/50 hover:text-bad"
          >
            Excluir
          </button>
        </form>
      </div>
    </div>
  );
}
