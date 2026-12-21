import assert from "node:assert/strict";
import { test } from "node:test";
import { gerarAnimacao } from "../src/animacao.js";
import { simular } from "../src/simulacao.js";

// Duas semanas completas a partir de 2025-01-05 (domingo), com contribuições
// na segunda da primeira semana e na sexta da segunda.
const semanas = [0, 1].map((semana) =>
  Array.from({ length: 7 }, (_, dia) => {
    const data = new Date(Date.UTC(2025, 0, 5 + semana * 7 + dia)).toISOString().slice(0, 10);
    const quantidade = (semana === 0 && dia === 1) || (semana === 1 && dia === 5) ? 3 : 0;
    return { data, quantidade, nivel: quantidade ? 2 : 0 };
  }),
);

test("cada dia com contribuições ganha uma animação que apaga o verde", () => {
  const svg = gerarAnimacao({ semanas }, simular({ semanas }));
  const apagando = svg.match(/<animate attributeName="fill"[^>]*>/g);
  assert.equal(apagando.length, 2);
  for (const animacao of apagando) {
    assert.match(animacao, /values="#40c463;#ebedf0"/);
  }
});

test("os quadradinhos somem na ordem em que o Pac-Man passa", () => {
  const simulacao = simular({ semanas });
  const svg = gerarAnimacao({ semanas }, simulacao, { segundosPorPasso: 1, pausaNoFim: 2 });
  const momentos = [...svg.matchAll(/attributeName="fill"[^>]*keyTimes="0;([\d.]+)"\/>/g)].map(([, momento]) => Number(momento));
  // 6 passos de 1s + 2s de pausa = 8s: come no passo 1 (1/8) e no passo 6 (6/8).
  assert.deepEqual(momentos, [1 / 8, 6 / 8]);
});

test("o Pac-Man passa pelo centro de todos os quadradinhos do caminho", () => {
  const simulacao = simular({ semanas });
  const svg = gerarAnimacao({ semanas }, simulacao);
  // O Pac-Man é desenhado por último, depois dos fantasmas.
  const translate = movimentos(svg).at(-1);
  assert.equal(translate.length, simulacao.passos.length + 1);
  // Primeiro dia: depois do espaço dos dias da semana (24) e dos meses (14).
  assert.equal(translate[0], "34 24");
});

// Quinze semanas sem contribuições, menos o último sábado: um caminho de 21
// passos, longo o bastante para os quatro fantasmas entrarem.
const semanasLongas = Array.from({ length: 15 }, (_, semana) =>
  Array.from({ length: 7 }, (_, dia) => {
    const data = new Date(Date.UTC(2025, 0, 5 + semana * 7 + dia)).toISOString().slice(0, 10);
    const quantidade = semana === 14 && dia === 6 ? 1 : 0;
    return { data, quantidade, nivel: quantidade ? 1 : 0 };
  }),
);

test("os quatro fantasmas aparecem e andam pela grade", () => {
  const simulacao = simular({ semanas: semanasLongas });
  const svg = gerarAnimacao({ semanas: semanasLongas }, simulacao);
  const [blinky, pinky, inky, clyde, pacman] = movimentos(svg);

  for (const fantasma of [blinky, pinky, inky, clyde]) {
    assert.equal(fantasma.length, pacman.length);
    assert.ok(new Set(fantasma).size > 1);
  }
  for (const nome of ["#ff0000", "#ffb8ff", "#00ffff", "#ffb852"]) {
    assert.ok(svg.includes(`fill="${nome}"`));
  }
});

test("fantasmas que não teriam onde andar não aparecem", () => {
  const simulacao = simular({ semanas });
  const svg = gerarAnimacao({ semanas }, simulacao);
  assert.equal(movimentos(svg).length, 2);
});

function movimentos(svg) {
  return [...svg.matchAll(/type="translate" dur="[^"]*" repeatCount="indefinite" values="([^"]+)"/g)].map(([, valores]) => valores.split(";"));
}

test("no tema escuro usa as cores escuras do GitHub", () => {
  const svg = gerarAnimacao({ semanas }, simular({ semanas }), { tema: "escuro" });
  assert.ok(svg.includes('fill="#161b22"'));
  assert.ok(!svg.includes("#ebedf0"));
  assert.match(svg, /values="#006d32;#161b22"/);
});

test("o placar soma os commits comidos até chegar no total", () => {
  const simulacao = simular({ semanas });
  const svg = gerarAnimacao({ semanas }, simulacao, { segundosPorPasso: 1, pausaNoFim: 2 });
  const placar = [...svg.matchAll(/Pontos: (\d+)<animate[^>]*keyTimes="([^"]+)"/g)].map(([, total, keyTimes]) => [
    Number(total),
    keyTimes,
  ]);
  // Come 3 commits no passo 1 e mais 3 no passo 6, numa animação de 8s.
  assert.deepEqual(placar, [
    [0, "0;0.125"],
    [3, "0;0.125;0.75"],
    [6, "0;0.75"],
  ]);
});

test("se começa em cima de um dia verde, o placar já começa com ele", () => {
  const comVerdeNoInicio = semanas.map((dias, semana) =>
    dias.map((dia, i) => (semana === 0 && i === 0 ? { ...dia, quantidade: 2, nivel: 1 } : dia)),
  );
  const svg = gerarAnimacao({ semanas: comVerdeNoInicio }, simular({ semanas: comVerdeNoInicio }));
  const totais = [...svg.matchAll(/Pontos: (\d+)/g)].map(([, total]) => Number(total));
  assert.deepEqual(totais, [2, 5, 8]);
});

test("o placar conta os fantasmas comidos", () => {
  // Um commit em cada domingo até a semana 45 e uma pastilha na semana 30.
  const semanasComPastilha = Array.from({ length: 50 }, (_, semana) =>
    Array.from({ length: 7 }, (_, dia) => {
      const data = new Date(Date.UTC(2025, 0, 5 + semana * 7 + dia)).toISOString().slice(0, 10);
      if (dia !== 0 || semana < 1 || semana > 45) return { data, quantidade: 0, nivel: 0 };
      return semana === 30 ? { data, quantidade: 5, nivel: 4 } : { data, quantidade: 1, nivel: 1 };
    }),
  );
  const simulacao = simular({ semanas: semanasComPastilha }, { fantasmasMatam: false });
  const comidos = simulacao.fantasmasComidos.length;
  assert.ok(comidos > 0);
  const svg = gerarAnimacao({ semanas: semanasComPastilha }, simulacao);
  assert.match(svg, /Fantasmas comidos: 1</);
  assert.match(svg, new RegExp(`Pontos: 49 · Fantasmas comidos: ${comidos}<`));
  assert.ok(!svg.includes(`Fantasmas comidos: ${comidos + 1}`));
  // A pastilha e o corpo azul do fantasma assustado aparecem na animação.
  assert.ok(svg.includes('r="6" fill="#ffb8ae"'));
  assert.ok(svg.includes('fill="#2121de" d="M0 28'));
});

test("no fim da partida o Pac-Man some e toca a animação de morte uma vez", () => {
  const simulacao = simular({ semanas });
  // 6 passos de 1s + 2s de pausa = 8s: a morte começa em 6/8 e dura 1,5s.
  const svg = gerarAnimacao({ semanas }, simulacao, { segundosPorPasso: 1, pausaNoFim: 2 });

  assert.match(svg, /values="1;0" keyTimes="0;0.75"/);
  assert.match(svg, /values="0;1" keyTimes="0;0.75"/);

  const morte = svg.match(/<animate attributeName="d" dur="8s"[^>]*values="([^"]+)" keyTimes="([^"]+)"/);
  const quadros = morte[1].split(";");
  const keyTimes = morte[2].split(";").map(Number);
  assert.equal(quadros.length, 7);
  assert.equal(quadros.at(-1), "M25 25 Z");
  assert.deepEqual(keyTimes, [0, 0.75, 0.7813, 0.8125, 0.8438, 0.875, 0.9063]);
});

test("as pupilas dos fantasmas olham para o lado em que eles andam", () => {
  const svg = gerarAnimacao({ semanas: semanasLongas }, simular({ semanas: semanasLongas }));
  const olhares = [...svg.matchAll(/<g><animateTransform attributeName="transform" type="translate"[^>]*values="([^"]+)"/g)].map(
    ([, valores]) => valores.split(";"),
  );
  assert.ok(olhares.length >= 4);
  for (const valores of olhares) {
    assert.ok(valores.every((valor) => ["1.5 1", "-1.5 1", "0 -1.5", "0 2"].includes(valor)));
  }
  // As pupilas fixas do sprite foram trocadas pelas que se movem.
  assert.ok(!svg.includes('cx="10.5" cy="13"'));
});

test("a fruta some quando é comida e mostra os commits do dia por um instante", () => {
  // Domingo da semana 0 vazio, segunda com 9 commits (fruta) e sexta da semana 1
  // com 3 (pastilha): 6 passos de 1s + 2s de pausa = 8s, comendo a fruta em 1/8.
  const comFruta = semanas.map((dias, semana) =>
    dias.map((dia) => (dia.quantidade ? { ...dia, quantidade: semana === 0 ? 9 : 3, nivel: 4 } : dia)),
  );
  // Sem perseguição, senão a pastilha do fim alongaria a partida.
  const simulacao = simular({ semanas: comFruta }, { distanciaDePerseguicao: 0 });
  const svg = gerarAnimacao({ semanas: comFruta }, simulacao, { segundosPorPasso: 1, pausaNoFim: 2 });
  assert.match(svg, /values="1;0" keyTimes="0;0.125"\/>\s*<svg[^>]*>\s*<path d="M8 18/);
  // O "+9" fica 1,5s na tela: de 1/8 até 2,5/8.
  assert.match(svg, />\+9<animate[^>]*values="0;1;0" keyTimes="0;0.125;0.3125"/);

  const semFruta = gerarAnimacao({ semanas }, simular({ semanas }));
  assert.ok(!semFruta.includes('d="M8 18'));
});

test("a grade mostra os meses em cima e segunda, quarta e sexta à esquerda", () => {
  const svg = gerarAnimacao({ semanas }, simular({ semanas }), { tema: "escuro" });
  // As duas semanas de teste começam em janeiro de 2025.
  assert.match(svg, /<text x="29" y="15"[^>]*fill="#8b949e">Jan<\/text>/);
  for (const dia of ["Seg", "Qua", "Sex"]) assert.match(svg, new RegExp(`<text x="5"[^>]*>${dia}</text>`));
  assert.ok(!svg.includes(">Dom<"));
});

test("quando morre, o placar perde metade dos pontos e conta a morte", () => {
  // Um corredor de uma linha só: o Blinky vem de frente e pega o Pac-Man.
  const corredor = Array.from({ length: 30 }, (_, semana) => [
    { data: new Date(Date.UTC(2025, 0, 5 + semana * 7)).toISOString().slice(0, 10), quantidade: semana > 0 ? 1 : 0, nivel: semana > 0 ? 1 : 0 },
  ]);
  const simulacao = simular({ semanas: corredor });
  const [{ passo }] = simulacao.mortes;
  const svg = gerarAnimacao({ semanas: corredor }, simulacao);
  assert.ok(svg.includes(`Pontos: ${simulacao.passos[passo].pontos} · Mortes: 1<`));
  // A animação de morte toca uma vez por morte no meio da partida e mais uma no fim.
  // É a última animação de "d" discreta: antes dela vêm as saias dos fantasmas.
  const animacoesDeD = [
    ...svg.matchAll(/<animate attributeName="d" dur="[\d.]+s" repeatCount="indefinite" calcMode="discrete" values="([^"]+)"/g),
  ];
  const quadros = animacoesDeD.at(-1)[1].split(";");
  const mortesNoMeio = simulacao.mortes.filter((morte) => morte.passo < simulacao.passos.length - 1).length;
  assert.equal(quadros.length, 1 + 6 * (mortesNoMeio + 1));
});

test("mesmo morrendo e renascendo, o Pac-Man sempre tem um ângulo válido", () => {
  // O mesmo corredor: parado morrendo e no salto em que renasce não há direção.
  const corredor = Array.from({ length: 30 }, (_, semana) => [
    { data: new Date(Date.UTC(2025, 0, 5 + semana * 7)).toISOString().slice(0, 10), quantidade: semana > 0 ? 1 : 0, nivel: semana > 0 ? 1 : 0 },
  ]);
  const simulacao = simular({ semanas: corredor });
  assert.ok(simulacao.mortes.length > 0);
  const svg = gerarAnimacao({ semanas: corredor }, simulacao);
  const [, valores, keyTimes] = svg.match(/type="rotate"[^>]*values="([^"]*)" keyTimes="([^"]*)"/);
  const angulos = valores.split(";");
  assert.ok(angulos.every((angulo) => ["0", "90", "180", "270"].includes(angulo)));
  assert.equal(angulos.length, keyTimes.split(";").length);
});
