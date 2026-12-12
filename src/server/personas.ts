import { sql } from "./db";

export type Persona = {
  id: string;
  nome: string;
  papel: "analista" | "gestor";
  tracos: string;
  instrucoes: string;
  modelo: string;
  skills: string;
  ativo: boolean;
  foto_url: string | null;
  /** o cargo escrito: "Gestora editorial", "Redatora". Humaniza o quadro. */
  titulo: string | null;
  /**
   * Em quais salas do escritório esta pessoa senta.
   *
   * Era deduzido do papel no código — gestor ia para Supervisão, analista ia
   * para Pauta e Criação, e Publicação ficava "sala vazia" para sempre. Dedução
   * não é configuração: não havia como dizer que o Bruno cuida da Pauta e a
   * Carla da Criação, que é justamente o que o time quer declarar.
   */
  departamentos: string[];
};

export async function listPersonas(): Promise<Persona[]> {
  return sql<Persona[]>`select * from personas order by papel, nome`;
}

export async function listAnalysts(): Promise<Persona[]> {
  return sql<Persona[]>`select * from personas where papel = 'analista' and ativo order by nome`;
}

export async function getManager(): Promise<Persona | null> {
  const [m] = await sql<Persona[]>`select * from personas where papel = 'gestor' and ativo order by nome limit 1`;
  return m ?? null;
}

/**
 * Quem senta em cada sala do escritório.
 *
 * Lê a configuração, e não o papel: era o papel que decidia antes, no código,
 * e por isso a Publicação ficava "sala vazia" para sempre e não havia como
 * dizer que uma pessoa cuida da Pauta e outra da Criação.
 *
 * Pessoa inativa não aparece: o escritório mostra quem está trabalhando hoje.
 */
export async function lotacao(): Promise<Map<string, Persona[]>> {
  const todas = await sql<Persona[]>`select * from personas where ativo order by papel, nome`;
  const mapa = new Map<string, Persona[]>();
  for (const p of todas) {
    for (const d of p.departamentos ?? []) {
      const lista = mapa.get(d) ?? [];
      lista.push(p);
      mapa.set(d, lista);
    }
  }
  return mapa;
}

export async function getPersona(id: string): Promise<Persona | null> {
  const [p] = await sql<Persona[]>`select * from personas where id = ${id}`;
  return p ?? null;
}

export type PersonaPatch = Partial<
  Pick<
    Persona,
    "nome" | "tracos" | "instrucoes" | "modelo" | "skills" | "ativo" | "foto_url" | "titulo" | "departamentos"
  >
>;

export async function updatePersona(id: string, patch: PersonaPatch): Promise<void> {
  const keys = Object.keys(patch) as string[];
  if (keys.length === 0) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql`update personas set ${sql(patch as any, ...keys)} where id = ${id}`;
}

export async function createPersona(input: {
  nome: string;
  papel: "analista" | "gestor";
  tracos: string;
  instrucoes: string;
}): Promise<void> {
  await sql`insert into personas (nome, papel, tracos, instrucoes)
    values (${input.nome}, ${input.papel}, ${input.tracos}, ${input.instrucoes})
    on conflict (nome) do nothing`;
}
