// Login automatico SO em desenvolvimento local, para abrir o app ja logado.
// Ativa somente com NODE_ENV=development E DEV_AUTO_LOGIN=1 (ver .env.local, nao commitado).
// Em producao (Vercel) NODE_ENV=production: cai sempre no Logto real, sem mudanca de comportamento.
import { getLogtoContext as getLogtoContextReal } from "@logto/next/server-actions";

const LOGIN_AUTOMATICO =
  process.env.NODE_ENV === "development" && process.env.DEV_AUTO_LOGIN === "1";

const USUARIO_LOCAL = { sub: "local-dev", name: "Modo local", email: "local@localhost" };

type Args = Parameters<typeof getLogtoContextReal>;

export async function getLogtoContext(config: Args[0], opts?: Args[1]) {
  if (LOGIN_AUTOMATICO) {
    return {
      isAuthenticated: true,
      claims: USUARIO_LOCAL,
      userInfo: { name: USUARIO_LOCAL.name, email: USUARIO_LOCAL.email },
    } as Awaited<ReturnType<typeof getLogtoContextReal>>;
  }
  return getLogtoContextReal(config, opts);
}
