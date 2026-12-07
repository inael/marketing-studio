"use client";

import { useEffect } from "react";

/**
 * Cor de hover de cada botão, pelo nome da ação (a primeira palavra do texto).
 * São seis cores, e cada uma tem um grupo de nomes; o CSS (globals.css) pinta
 * cada número com a sua cor. Para mudar a cor de uma ação, mude o número aqui.
 *
 *   0 amarelo : ajustar, editar, abrir
 *   1 verde   : aprovar, salvar, confirmar, publicar
 *   2 azul    : adiar, ver, testar, atualizar
 *   3 vermelho: remover, excluir, apagar, desconectar
 *   4 roxo    : criar, adicionar, conectar, gerar
 *   5 laranja : revisar, voltar, cancelar, proximo
 *
 * Botão com nome que não esteja aqui fica sem data-cor e usa o amarelo padrão.
 */
const MAPA: Record<string, number> = {
  ajustar: 0, editar: 0, abrir: 0,
  aprovar: 1, salvar: 1, confirmar: 1, publicar: 1,
  adiar: 2, ver: 2, testar: 2, atualizar: 2,
  remover: 3, excluir: 3, apagar: 3, desconectar: 3,
  criar: 4, adicionar: 4, conectar: 4, gerar: 4,
  revisar: 5, voltar: 5, cancelar: 5, proximo: 5,
};

const SELETOR = 'button, [role="tab"], a[href][class*="rounded-md"][class*="border"]';

function primeiraPalavra(texto: string): string {
  return texto
    .trim()
    .split(/\s+/)[0]
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function CorBotoes() {
  useEffect(() => {
    let agendado = false;

    function marcar() {
      agendado = false;
      document.querySelectorAll<HTMLElement>(SELETOR).forEach((el) => {
        const cor = MAPA[primeiraPalavra(el.textContent ?? "")];
        if (cor === undefined) el.removeAttribute("data-cor");
        else if (el.getAttribute("data-cor") !== String(cor)) el.setAttribute("data-cor", String(cor));
      });
    }

    function agendar() {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(marcar);
    }

    marcar();
    const obs = new MutationObserver(agendar);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, []);

  return null;
}
