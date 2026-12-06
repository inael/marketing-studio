import { createAvatar } from "@dicebear/core";
import { pixelArt } from "@dicebear/collection";

/**
 * Bonequinho pixel art derivado do nome.
 *
 * Gerado aqui dentro, sem rede: o pacote desenha o SVG localmente, então o
 * escritório não depende de serviço de terceiro nem manda nome nenhum pra
 * fora. O mesmo nome devolve sempre o mesmo rosto, que é o que faz a pessoa
 * reconhecer quem é quem sem ler a legenda.
 *
 * Serve de retrato provisório: quando a persona tiver foto de verdade, ela
 * ganha a frente.
 */
export function avatarPixel(semente: string): string {
  const svg = createAvatar(pixelArt, {
    seed: semente || "equipe",
    size: 96,
    backgroundColor: ["transparent"],
  }).toString();
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
