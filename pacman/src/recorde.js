import { existsSync, readFileSync } from "node:fs";

// O recorde é a maior pontuação (commits comidos, menos o que se perde nas
// mortes) que o Pac-Man já fez numa partida, com o dia em que foi batido. Ele vive no branch output, em
// recorde.json, e a GitHub Action o traz de volta antes de gerar a animação.

export function lerRecorde(arquivo) {
  if (!existsSync(arquivo)) return null;
  try {
    const recorde = JSON.parse(readFileSync(arquivo, "utf-8"));
    return Number.isFinite(recorde?.commits) ? recorde : null;
  } catch {
    return null;
  }
}

// Devolve o recorde depois desta partida: o anterior, ou a partida de hoje se
// ela comeu mais commits.
export function atualizarRecorde(anterior, commits, data) {
  if (anterior && anterior.commits >= commits) return anterior;
  return { commits, data };
}
