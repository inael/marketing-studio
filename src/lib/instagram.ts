/**
 * Tira o @perfil de qualquer coisa que a pessoa colar.
 *
 * Na prática ninguém digita o handle limpo: cola a URL da barra do navegador
 * (com `?igsh=` do compartilhamento), o `@` do app ou o nome com espaço sobrando.
 * Normalizar aqui evita salvar "https://instagram.com/rdstation/" como se fosse
 * um username, que depois falha no Graph sem explicar por quê.
 *
 * Devolve null quando não sobra nada que pareça um handle do Instagram.
 */
export function usernameInstagram(bruto: string): string | null {
  let v = (bruto ?? "").trim();
  if (!v) return null;

  // URL completa ou colada sem protocolo (instagram.com/perfil)
  const comoUrl = v.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)/i);
  if (comoUrl) v = comoUrl[1];

  // corta só no que é sufixo de URL (?igsh=…, #âncora). Espaço no meio NÃO é
  // cortado de propósito: "perfil com espaço" não é um handle, e pegar a
  // primeira palavra salvaria um concorrente que a pessoa não pediu.
  v = v.replace(/^@+/, "").replace(/\/+$/, "").split(/[?#]/)[0].trim().toLowerCase();

  // páginas do próprio Instagram que não são perfil de ninguém
  if (!v || ["p", "reel", "reels", "explore", "stories", "accounts", "direct"].includes(v)) return null;
  // regra da Meta: letras, números, ponto e underline, até 30
  if (!/^[a-z0-9._]{1,30}$/.test(v)) return null;
  return v;
}
