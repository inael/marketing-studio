"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { updatePersona } from "@/server/personas";
import { DEPARTAMENTOS } from "@/server/workflow";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function savePersona(id: string, formData: FormData) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) redirect("/logto/sign-in");
  await updatePersona(id, {
    nome: str(formData, "nome"),
    // o cargo escrito é o que faz o quadro falar de gente: "Gestora editorial"
    // no lugar de "gestor", que é só o papel técnico de permissão
    titulo: str(formData, "titulo") || null,
    tracos: str(formData, "tracos"),
    instrucoes: str(formData, "instrucoes"),
    modelo: str(formData, "modelo"),
    skills: str(formData, "skills"),
    ativo: formData.get("ativo") === "on",
  });
  revalidatePath("/time");
  redirect("/time");
}

/**
 * Em que salas uma pessoa trabalha.
 *
 * Valida contra a lista real de departamentos em vez de gravar o que vier: a
 * lotação é lida pelo escritório e pelo quadro, e um departamento inventado
 * deixaria a pessoa invisível nos dois sem nenhum erro aparecer.
 */
export async function definirLotacao(
  id: string,
  departamentos: string[]
): Promise<{ ok: boolean; error?: string }> {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return { ok: false, error: "faça login de novo" };
  const validos = DEPARTAMENTOS.map((d) => d.key as string);
  const limpos = [...new Set(departamentos.filter((d) => validos.includes(d)))];
  await updatePersona(id, { departamentos: limpos });
  revalidatePath("/time");
  revalidatePath("/workflow");
  return { ok: true };
}

export async function setPersonaFoto(id: string, url: string): Promise<{ ok: boolean }> {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return { ok: false };
  await updatePersona(id, { foto_url: url });
  revalidatePath("/time");
  revalidatePath(`/time/${id}`);
  return { ok: true };
}
