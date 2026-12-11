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

/**
 * O retrato do gestor por IA, nos dois humores.
 *
 * Mesmo rosto, boca diferente: ligado ele sorri, desligado fica emburrado. A
 * cara é a mesma de propósito — trocar o retrato inteiro pareceria outra
 * pessoa, e o que muda aqui não é quem é, é se está trabalhando.
 *
 * As duas versões são geradas juntas e entregues à tela de uma vez, porque a
 * chave troca o humor na hora do clique: buscar a segunda imagem do servidor
 * deixaria o rosto piscar justo no momento em que ele deveria reagir.
 */
export function retratoDoGestor(): { feliz: string; triste: string } {
  const render = (mouth: "happy01" | "sad01") =>
    `data:image/svg+xml;base64,${Buffer.from(
      createAvatar(pixelArt, {
        seed: "gestor-ia",
        size: 96,
        backgroundColor: ["transparent"],
        mouth: [mouth],
      }).toString()
    ).toString("base64")}`;
  return { feliz: render("happy01"), triste: render("sad01") };
}
