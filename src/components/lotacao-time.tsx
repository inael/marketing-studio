"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { definirLotacao } from "@/app/(app)/time/actions";

export type PessoaLotacao = {
  id: string;
  nome: string;
  titulo: string;
  papel: string;
  foto: string;
  temFoto: boolean;
  departamentos: string[];
};

/**
 * Quem trabalha em cada sala, dito por quem monta o time.
 *
 * A lotação era uma regra escondida no código: gestor ia para Supervisão,
 * analista ia para Pauta e Criação, Publicação não tinha cadeira. Então o
 * escritório mostrava a mesma pessoa em duas salas e uma sala vazia para
 * sempre, e não havia onde corrigir — porque não havia o que corrigir, era
 * código.
 *
 * Uma grade de pessoas por departamento, e não um campo por pessoa: a pergunta
 * que se faz ao montar um time é "quem cobre a Supervisão?", olhando a coluna
 * inteira. Com um campo por pessoa, responder isso exigiria abrir quatro
 * fichas e guardar as respostas de cabeça.
 *
 * Cada clique grava sozinho, sem botão de salvar: é uma caixa só mudando de
 * estado, e um formulário em volta disso faria perder a alteração de quem
 * esquecesse de confirmar.
 */
export function LotacaoTime({
  pessoas,
  departamentos,
}: {
  pessoas: PessoaLotacao[];
  departamentos: { key: string; label: string; cor: string }[];
}) {
  const [estado, setEstado] = useState<Record<string, string[]>>(
    Object.fromEntries(pessoas.map((p) => [p.id, p.departamentos]))
  );
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  function alternar(id: string, dep: string) {
    const antes = estado[id] ?? [];
    const alvo = antes.includes(dep) ? antes.filter((d) => d !== dep) : [...antes, dep];
    setEstado((e) => ({ ...e, [id]: alvo }));
    setErro(null);
    startTransition(async () => {
      const r = await definirLotacao(id, alvo);
      if (!r.ok) {
        setEstado((e) => ({ ...e, [id]: antes }));
        setErro(r.error ?? "não deu para salvar a lotação");
      }
    });
  }

  if (pessoas.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-faint">
        nenhuma pessoa ativa no time
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-panel">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <caption className="sr-only">
          Quem trabalha em cada departamento. Marque a caixa para lotar a pessoa na sala.
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-faint">
            <th className="px-4 py-2 font-medium">Pessoa</th>
            {departamentos.map((d) => (
              <th key={d.key} className="px-3 py-2 text-center font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: d.cor }} />
                  {d.label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pessoas.map((p) => (
            <tr key={p.id} className="border-b border-line/60 last:border-b-0">
              <td className="px-4 py-2">
                <Link href={`/time/${p.id}`} className="flex items-center gap-2.5 hover:underline">
                  <Image
                    src={p.foto}
                    alt=""
                    aria-hidden
                    width={28}
                    height={28}
                    unoptimized
                    className={`h-7 w-7 shrink-0 rounded-full bg-panel2 ${
                      p.temFoto ? "border border-line object-cover" : "[image-rendering:pixelated]"
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-ink">{p.nome}</span>
                    <span className="block truncate text-[11px] text-faint">{p.titulo || p.papel}</span>
                  </span>
                </Link>
              </td>
              {departamentos.map((d) => {
                const marcado = (estado[p.id] ?? []).includes(d.key);
                return (
                  <td key={d.key} className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={marcado}
                      disabled={pendente}
                      onChange={() => alternar(p.id, d.key)}
                      aria-label={`${p.nome} trabalha em ${d.label}`}
                      className="h-4 w-4 rounded border-line bg-panel2 accent-ink disabled:opacity-50"
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {erro && (
        <p role="alert" className="border-t border-line px-4 py-2 text-xs text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}
