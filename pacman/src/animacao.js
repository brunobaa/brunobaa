import { ALTURA_GRADE, COR_TEXTO, MARGEM, TAMANHO_CELULA, TEMAS, gerarGrade, posicaoDaCelula } from "./grade.js";
import { carregarSprite } from "./sprites.js";

const TAMANHO_PACMAN = 13;
const TAMANHO_FANTASMA = 12;
const TAMANHO_PASTILHA = 10;
const TAMANHO_FRUTA = 13;
// Segundos que o "+N" da fruta fica na tela depois que ela é comida.
const DURACAO_DO_BONUS = 1.5;
// Segundos que a animação de morte do Pac-Man leva, no máximo a pausa do fim.
const DURACAO_DA_MORTE = 1.5;
const ALTURA_PLACAR = 18;

// Cor do "+N" da fruta bônus em cada tema.
const COR_BONUS = {
  claro: "#cf222e",
  escuro: "#ff7b72",
};

// Sprite de cada estado do fantasma; "inativo" não desenha nada.
const SPRITE_DO_ESTADO = {
  normal: (nome) => `fantasma-${nome}`,
  assustado: () => "fantasma-assustado",
  piscando: () => "fantasma-piscando",
  olhos: () => "fantasma-olhos",
};

// Ângulo do Pac-Man (o sprite olha para a direita) conforme a direção do passo.
const ANGULOS = {
  "1,0": 0,
  "0,1": 90,
  "-1,0": 180,
  "0,-1": 270,
};

// Gera o SVG da partida simulada por simular() na grade de contribuições.
// Cada quadradinho verde fica cinza no instante em que o Pac-Man o come, os
// quatro fantasmas andam pela grade com a personalidade de cada um e no fim o
// Pac-Man morre, a animação para um pouco e recomeça do zero.
export function gerarAnimacao(
  contribuicoes,
  simulacao,
  { tema = "claro", segundosPorPasso = 0.15, pausaNoFim = 2, recorde = null } = {},
) {
  const { passos } = simulacao;
  const cores = TEMAS[tema];
  const tempoAndando = (passos.length - 1) * segundosPorPasso;
  const duracao = tempoAndando + pausaNoFim;
  // Momento (de 0 a 1 na animação toda) em que o Pac-Man chega em cada passo.
  const momentos = passos.map((_, i) => (i * segundosPorPasso) / duracao);

  const comidoEm = new Map(
    passos.flatMap((passo, i) => (passo.come ? [[`${passo.semana},${passo.diaDaSemana}`, momentos[i]]] : [])),
  );

  const conteudoDaCelula = (semana, diaDaSemana, dia) => {
    const momento = comidoEm.get(`${semana},${diaDaSemana}`);
    if (momento === undefined) return "";
    return `<animate attributeName="fill" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="${cores[dia.nivel]};${cores[0]}" keyTimes="0;${formatar(momento)}"/>`;
  };

  const centros = passos.map((passo) => {
    const { x, y } = posicaoDaCelula(passo.semana, passo.diaDaSemana);
    return `${x + TAMANHO_CELULA / 2} ${y + TAMANHO_CELULA / 2}`;
  });
  // Parado (morrendo) ou no salto em que renasce não há direção: ele continua
  // virado para o mesmo lado. Um valor vazio faria o navegador ignorar a rotação.
  let angulo = 0;
  const angulos = passos.map((passo, i) => {
    const anterior = passos[i - 1] ?? passo;
    angulo = ANGULOS[`${passo.semana - anterior.semana},${passo.diaDaSemana - anterior.diaDaSemana}`] ?? angulo;
    return angulo;
  });
  // O último valor se repete no fim para o Pac-Man ficar parado durante a pausa.
  const keyTimes = [...momentos, 1].map(formatar).join(";");

  // O Pac-Man morre quando um fantasma o pega e também no fim da partida: o
  // sprite normal some e a animação de morte toca uma vez em cada morte,
  // sincronizada com o ciclo. A do fim toca durante a pausa.
  const inicioDaMorte = tempoAndando / duracao;
  const ultimo = passos.length - 1;
  const inicios = [
    ...simulacao.mortes.filter(({ passo }) => passo < ultimo).map(({ passo }) => momentos[passo]),
    inicioDaMorte,
  ];
  const duracaoDaMorte = Math.min(DURACAO_DA_MORTE, pausaNoFim);
  const morte = carregarSprite("pacman-morte", {
    x: -TAMANHO_PACMAN / 2,
    y: -TAMANHO_PACMAN / 2,
    tamanho: TAMANHO_PACMAN,
  }).replace(/<animate[^>]*values="([^"]+)"\s*\/>/, (_, valores) => {
    const quadros = valores.split(";").map((quadro) => quadro.trim());
    const keyTimesDaMorte = [
      0,
      ...inicios.flatMap((inicio) => quadros.map((_, i) => inicio + (i * duracaoDaMorte) / quadros.length / duracao)),
    ];
    const todosOsQuadros = [quadros[0], ...inicios.flatMap(() => quadros)];
    return `<animate attributeName="d" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="${todosOsQuadros.join(";")}" keyTimes="${keyTimesDaMorte.map(formatar).join(";")}"/>`;
  });

  // 1 nos passos em que o Pac-Man aparece inteiro; no último ele já está morrendo.
  const vivo = passos.map((passo, i) => (i < ultimo && passo.estado === "vivo" ? 1 : 0));

  const pacman = `<g>
    <animateTransform attributeName="transform" type="translate" dur="${duracao}s" repeatCount="indefinite" values="${[...centros, centros.at(-1)].join(";")}" keyTimes="${keyTimes}"/>
    <g>
      <animateTransform attributeName="transform" type="rotate" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="${[...angulos, angulos.at(-1)].join(";")}" keyTimes="${keyTimes}"/>
      <g opacity="${vivo[0]}">
        ${animarDiscreto("opacity", vivo, momentos, duracao)}
        ${carregarSprite("pacman", { x: -TAMANHO_PACMAN / 2, y: -TAMANHO_PACMAN / 2, tamanho: TAMANHO_PACMAN })}
      </g>
      <g opacity="${1 - vivo[0]}">
        ${animarDiscreto("opacity", vivo.map((visivel) => 1 - visivel), momentos, duracao)}
        ${morte}
      </g>
    </g>
  </g>`;

  // Os fantasmas andam conforme a simulação. Cada estado tem o seu sprite, e só
  // o sprite do estado atual fica visível em cada passo.
  const fantasmas = simulacao.fantasmas.map(({ nome, posicoes, estados }) => {
    const centrosDoFantasma = posicoes.map(({ semana, dia }) => {
      const { x, y } = posicaoDaCelula(semana, dia);
      return `${x + TAMANHO_CELULA / 2} ${y + TAMANHO_CELULA / 2}`;
    });
    const pupilas = animarPupilas(posicoes, momentos, duracao);
    const camadas = Object.entries(SPRITE_DO_ESTADO)
      .filter(([estado]) => estados.includes(estado))
      .map(([estado, sprite]) => {
        const visivel = estados.map((atual) => (atual === estado ? 1 : 0));
        return `<g opacity="${visivel[0]}">
      ${animarDiscreto("opacity", visivel, momentos, duracao)}
      ${olharPara(carregarSprite(sprite(nome), { x: -TAMANHO_FANTASMA / 2, y: -TAMANHO_FANTASMA / 2, tamanho: TAMANHO_FANTASMA }), pupilas)}
    </g>`;
      });
    return `<g>
    <animateTransform attributeName="transform" type="translate" dur="${duracao}s" repeatCount="indefinite" values="${[...centrosDoFantasma, centrosDoFantasma.at(-1)].join(";")}" keyTimes="${keyTimes}"/>
    ${camadas.join("\n    ")}
  </g>`;
  });

  // Pastilhas piscando em cima dos dias mais fortes, até o Pac-Man comê-las. Se
  // a partida acaba antes (fim de jogo), elas ficam até o fim.
  const pastilhas = simulacao.pastilhas.map(({ semana, dia }) => {
    const { x, y } = posicaoDaCelula(semana, dia);
    const comida = comidoEm.get(`${semana},${dia}`);
    return `<g>
    ${comida === undefined ? "" : `<animate attributeName="opacity" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="1;0" keyTimes="0;${formatar(comida)}"/>`}
    ${carregarSprite("pastilha", { x: x + (TAMANHO_CELULA - TAMANHO_PASTILHA) / 2, y: y + (TAMANHO_CELULA - TAMANHO_PASTILHA) / 2, tamanho: TAMANHO_PASTILHA })}
  </g>`;
  });

  const fruta = simulacao.fruta
    ? [gerarFruta(simulacao.fruta, comidoEm.get(`${simulacao.fruta.semana},${simulacao.fruta.dia}`), { duracao, tema })]
    : [];

  const placar = gerarPlacar(passos, momentos, simulacao, {
    duracao,
    cor: COR_TEXTO[tema],
  });

  return gerarGrade(contribuicoes, {
    tema,
    conteudoDaCelula,
    conteudoExtra: [...pastilhas, ...fruta, ...fantasmas, pacman, placar, gerarRecorde(contribuicoes, recorde, tema)].join(
      "\n  ",
    ),
    alturaExtra: ALTURA_PLACAR,
  });
}

// A fruta bônus no dia com mais commits do ano. Quando o Pac-Man a come, ela dá
// lugar por um instante a um "+N" com os commits daquele dia.
function gerarFruta({ semana, dia, quantidade }, comida, { duracao, tema }) {
  const { x, y } = posicaoDaCelula(semana, dia);
  const centro = { x: x + TAMANHO_CELULA / 2, y: y + TAMANHO_CELULA / 2 };
  const cereja = carregarSprite("cereja", {
    x: centro.x - TAMANHO_FRUTA / 2,
    y: centro.y - TAMANHO_FRUTA / 2,
    tamanho: TAMANHO_FRUTA,
  });
  // Sem ser comida (fim de jogo antes), a cereja só fica parada no lugar.
  if (comida === undefined) return cereja;
  const some = Math.min(comida + DURACAO_DO_BONUS / duracao, 1);
  return `<g>
    <animate attributeName="opacity" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="1;0" keyTimes="0;${formatar(comida)}"/>
    ${carregarSprite("cereja", { x: centro.x - TAMANHO_FRUTA / 2, y: centro.y - TAMANHO_FRUTA / 2, tamanho: TAMANHO_FRUTA })}
  </g>
  <text x="${centro.x}" y="${centro.y + 3}" text-anchor="middle" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="10" font-weight="bold" fill="${COR_BONUS[tema]}" opacity="0">+${quantidade}<animate attributeName="opacity" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="0;1;0" keyTimes="0;${formatar(comida)};${formatar(some)}"/></text>`;
}

// "Recorde: N (dia/mês/ano)" alinhado à direita da grade, na mesma linha do placar. Sem recorde
// (como nos testes), não desenha nada.
function gerarRecorde({ semanas }, recorde, tema) {
  if (recorde === null) return "";
  const direita = posicaoDaCelula(semanas.length - 1, 0).x + TAMANHO_CELULA;
  const y = ALTURA_GRADE + ALTURA_PLACAR / 2 + 2;
  return `<text x="${direita}" y="${y}" text-anchor="end" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" font-weight="bold" fill="${COR_TEXTO[tema]}">Recorde: ${recorde.commits} (${recorde.data.split("-").reverse().join("/")})</text>`;
}

// Placar embaixo da grade com os pontos (commits comidos, que caem pela metade a
// cada morte), os fantasmas comidos e as mortes. SVG não deixa animar o texto
// em si, então cada placar é um <text> que só aparece entre o momento em que
// ele é alcançado e o momento da próxima mudança.
function gerarPlacar(passos, momentos, { fantasmasComidos, mortes }, { duracao, cor }) {
  let fantasmas = 0;
  let morreu = 0;
  const totais = [];
  passos.forEach((passo, i) => {
    fantasmas += fantasmasComidos.filter((comido) => comido.passo === i).length;
    morreu += mortes.filter((morte) => morte.passo === i).length;
    const texto = [
      `Pontos: ${passo.pontos}`,
      fantasmas ? `Fantasmas comidos: ${fantasmas}` : "",
      morreu ? `Mortes: ${morreu}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (totais.at(-1)?.texto !== texto) totais.push({ texto, momento: momentos[i] });
  });

  const y = ALTURA_GRADE + ALTURA_PLACAR / 2 + 2;
  return totais
    .map(({ texto, momento }, i) => {
      const proximo = totais[i + 1]?.momento;
      const animacao =
        proximo === undefined
          ? `values="0;1" keyTimes="0;${formatar(momento)}"`
          : momento === 0
            ? `values="1;0" keyTimes="0;${formatar(proximo)}"`
            : `values="0;1;0" keyTimes="0;${formatar(momento)};${formatar(proximo)}"`;
      return `<text x="${MARGEM}" y="${y}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="${cor}" opacity="${momento === 0 ? 1 : 0}">${texto}<animate attributeName="opacity" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" ${animacao}/></text>`;
    })
    .join("\n  ");
}

// Quanto as pupilas saem do centro do olho, no tamanho do sprite (28), para
// cada direção em que o fantasma anda.
const OLHAR = {
  "1,0": "1.5 1",
  "-1,0": "-1.5 1",
  "0,-1": "0 -1.5",
  "0,1": "0 2",
};

// Anima as pupilas para o lado em que o fantasma andou por último; parado, ele
// continua olhando para o mesmo lado.
function animarPupilas(posicoes, momentos, duracao) {
  let olhar = OLHAR["1,0"];
  const porPasso = posicoes.map((posicao, i) => {
    const anterior = posicoes[i - 1] ?? posicao;
    olhar = OLHAR[`${posicao.semana - anterior.semana},${posicao.dia - anterior.dia}`] ?? olhar;
    return olhar;
  });
  const mudancas = porPasso.flatMap((valor, i) =>
    i === 0 || valor !== porPasso[i - 1] ? [{ valor, momento: momentos[i] }] : [],
  );
  return `<animateTransform attributeName="transform" type="translate" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="${mudancas.map(({ valor }) => valor).join(";")}" keyTimes="${mudancas.map(({ momento }) => formatar(momento)).join(";")}"/>`;
}

// Troca as pupilas fixas do sprite (olhando para a direita) por pupilas no
// centro do olho que se movem com a animação. Sprites sem pupilas não mudam.
function olharPara(sprite, animacaoDasPupilas) {
  return sprite.replace(
    /<circle cx="10\.5" cy="13" r="2" fill="#2121de"\/>\s*<circle cx="20\.5" cy="13" r="2" fill="#2121de"\/>/,
    `<g>${animacaoDasPupilas}<circle cx="9" cy="12" r="2" fill="#2121de"/><circle cx="19" cy="12" r="2" fill="#2121de"/></g>`,
  );
}

// <animate> discreto que só guarda os passos em que o valor muda.
function animarDiscreto(atributo, valoresPorPasso, momentos, duracao) {
  const mudancas = valoresPorPasso.flatMap((valor, i) =>
    i === 0 || valor !== valoresPorPasso[i - 1] ? [{ valor, momento: momentos[i] }] : [],
  );
  return `<animate attributeName="${atributo}" dur="${duracao}s" repeatCount="indefinite" calcMode="discrete" values="${mudancas.map(({ valor }) => valor).join(";")}" keyTimes="${mudancas.map(({ momento }) => formatar(momento)).join(";")}"/>`;
}

function formatar(numero) {
  return Number(numero.toFixed(4)).toString();
}
