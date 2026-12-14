import { caminhoAteOMaisProximo, chaveDe, lerGrade } from "./caminho.js";

// Simula a partida passo a passo: o Pac-Man comendo os dias com contribuições
// e os fantasmas com a personalidade do jogo original, que decidem a cada
// cruzamento para onde ir escolhendo o vizinho que fica mais perto do alvo.

// Ordem de desempate do jogo original: cima, esquerda, baixo, direita.
const DIRECOES = [
  { semana: 0, dia: -1 },
  { semana: -1, dia: 0 },
  { semana: 0, dia: 1 },
  { semana: 1, dia: 0 },
];

// Cada fantasma tem a sua casa em um ponto diferente da grade, de onde entra
// alguns passos depois do Pac-Man começar a andar. "lugar" é a semana, como
// fração da grade (0 = primeira, 1 = última), e o dia da semana da casa.
export const FANTASMAS = [
  { nome: "blinky", atraso: 5, lugar: { semana: 1, dia: 0 } },
  { nome: "pinky", atraso: 9, lugar: { semana: 0, dia: 6 } },
  { nome: "inky", atraso: 13, lugar: { semana: 1, dia: 6 } },
  { nome: "clyde", atraso: 17, lugar: { semana: 0.5, dia: 3 } },
];

// Converte o lugar de um fantasma no dia da grade. Se o dia ainda não existe
// (a última semana costuma estar pela metade), usa a mesma linha da semana anterior.
export function casaDoFantasma(lugar, semanas, existe) {
  let semana = Math.round(lugar.semana * (semanas.length - 1));
  while (semana > 0 && !existe.has(chaveDaPosicao({ semana, dia: lugar.dia }))) semana--;
  return { semana, dia: lugar.dia };
}

// O dia com mais commits do ano ganha a fruta bônus, e as pastilhas de poder
// ficam nos até 4 dias seguintes do nível mais alto, os de mais commits primeiro.
const MAXIMO_DE_PASTILHAS = 4;
// Quantos passos o susto dura e em quantos dos últimos o fantasma pisca.
export const DURACAO_DO_SUSTO = 30;
export const PASSOS_PISCANDO = 10;
// Por padrão o Pac-Man só larga o caminho para perseguir fantasmas assustados
// até essa distância, e a partida tem um limite de passos para nunca ficar infinita.
const DISTANCIA_DE_PERSEGUICAO = 12;
const LIMITE_DE_PASSOS = 2000;
// Quando um fantasma pega o Pac-Man, ele fica parado esses passos morrendo e
// depois renasce no lugar sorteado para o dia.
export const PASSOS_MORRENDO = 10;
// Com 3 vidas, a terceira morte é o fim de jogo.
export const VIDAS = 3;
// O Pac-Man começa a desviar quando um fantasma chega a essa distância.
const DISTANCIA_DE_PERIGO = 4;

// Os fantasmas andam um pouco mais devagar que o Pac-Man: ficam parados em um
// a cada quatro passos, senão o Blinky o alcançaria na primeira volta.
// Assustados, andam só em metade dos passos.
function andaNestePasso(passo, assustado) {
  return assustado ? passo % 2 === 0 : passo % 4 !== 3;
}

// Devolve { fruta, pastilhas }. A fruta é null quando só existe um dia forte:
// ele fica com a pastilha, senão a partida não teria nenhuma.
export function escolherBonus({ semanas }) {
  const fortes = semanas
    .flatMap((dias, semana) => dias.map((dia) => ({ semana, dia: diaDaSemanaDe(dia.data), ...dia })))
    .filter(({ nivel }) => nivel === 4)
    .sort((a, b) => b.quantidade - a.quantidade || a.data.localeCompare(b.data))
    .map(({ semana, dia, quantidade }) => ({ semana, dia, quantidade }));

  const fruta = fortes.length > 1 ? fortes.shift() : null;
  return { fruta, pastilhas: fortes.slice(0, MAXIMO_DE_PASTILHAS).map(({ semana, dia }) => ({ semana, dia })) };
}

// Onde o Pac-Man renasce quando morre: um dia da grade sorteado com a data do
// último dia como semente, então o lugar é o mesmo o dia todo e muda no dia seguinte.
export function lugarDeRenascer(semanas, existe) {
  const sorteio = gerador(semanas.at(-1).at(-1).data);
  const dias = [...existe].sort();
  const [semana, dia] = dias[Math.floor(sorteio() * dias.length)].split(",").map(Number);
  return { semana, diaDaSemana: dia };
}

// Gerador de números de 0 a 1 que sempre dá a mesma sequência para o mesmo
// texto (mulberry32 com a semente tirada do texto).
function gerador(texto) {
  let semente = [...texto].reduce((soma, letra) => Math.imul(soma ^ letra.charCodeAt(0), 2654435761), 1779033703);
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Para onde cada fantasma quer ir, como no jogo original:
// - Blinky persegue o Pac-Man direto;
// - Pinky mira 4 quadradinhos na frente do Pac-Man, para cortar o caminho;
// - Inky mira o ponto 2 quadradinhos na frente do Pac-Man espelhado em
//   relação ao Blinky, então os dois acabam cercando o Pac-Man;
// - Clyde persegue o Pac-Man quando está longe, mas foge para o canto dele
//   (sábado da primeira semana) quando chega a menos de 8 quadradinhos.
export function alvoDoFantasma(nome, { pacman, direcaoDoPacman, blinky, fantasma }) {
  const naFrente = (quadradinhos) => ({
    semana: pacman.semana + direcaoDoPacman.semana * quadradinhos,
    dia: pacman.dia + direcaoDoPacman.dia * quadradinhos,
  });

  switch (nome) {
    case "blinky":
      return pacman;
    case "pinky":
      return naFrente(4);
    case "inky": {
      const meio = naFrente(2);
      return { semana: 2 * meio.semana - blinky.semana, dia: 2 * meio.dia - blinky.dia };
    }
    case "clyde":
      return distancia2(fantasma, pacman) > 8 * 8 ? pacman : { semana: 0, dia: 6 };
  }
}

// Devolve os passos do Pac-Man ({ semana, diaDaSemana, come }, com "come" true
// quando ele come um dia com contribuições), a fruta ({ semana, dia, quantidade }
// ou null), as pastilhas, os fantasmas comidos
// ({ passo, nome }) e, para cada fantasma que chegou a entrar, a posição
// { semana, dia } e o estado em cada passo do Pac-Man. O
// estado é "inativo" antes de ele entrar, "normal", "assustado" e depois
// "piscando" quando o Pac-Man come uma pastilha, e "olhos" depois de comido.
// Cada passo do Pac-Man também diz se ele está "vivo" ou "morrendo" e quantos
// pontos (commits comidos) ele tem; morrer custa metade dos pontos e a terceira
// morte acaba a partida. As mortes vêm em "mortes" ({ passo }). Com
// fantasmasMatam false ninguém morre.
export function simular(
  contribuicoes,
  { distanciaDePerseguicao = DISTANCIA_DE_PERSEGUICAO, fantasmasMatam = true } = {},
) {
  const { existe, verdes, inicio } = lerGrade(contribuicoes.semanas);
  const { fruta, pastilhas } = escolherBonus(contribuicoes);
  const ehPastilha = new Set(pastilhas.map(chaveDaPosicao));
  let sustoAte = -1;
  const fantasmasComidos = [];
  const mortes = [];
  const renascer = lugarDeRenascer(contribuicoes.semanas, existe);
  const quantidades = new Map(
    contribuicoes.semanas.flatMap((dias, semana) =>
      dias.map((dia) => [chaveDe(semana, diaDaSemanaDe(dia.data)), dia.quantidade]),
    ),
  );
  let pontos = 0;
  let morrendoAte = -1;
  let fimDeJogo = false;

  const fantasmas = FANTASMAS.map(({ nome, atraso, lugar }) => {
    const casa = casaDoFantasma(lugar, contribuicoes.semanas, existe);
    return {
      nome,
      atraso,
      entraEm: atraso,
      casa,
      posicao: casa,
      direcao: { semana: 0, dia: 0 },
      estado: "inativo",
      assustado: false,
      posicoes: [],
      estados: [],
    };
  });

  // O Pac-Man vai de verde em verde pelo caminho mais curto, como antes, mas
  // larga o caminho para perseguir um fantasma assustado que esteja perto. Se
  // os verdes acabam no meio de uma perseguição, a partida continua até ela acabar.
  const passos = [];
  andar(inicio);
  let plano = [];
  while (passos.length < LIMITE_DE_PASSOS && !fimDeJogo) {
    const atual = passos.at(-1);

    // Morrendo, ele fica parado; no fim, renasce no lugar sorteado do dia.
    if (passos.length - 1 < morrendoAte) {
      andar(atual, "morrendo");
      continue;
    }
    if (atual.estado === "morrendo") {
      plano = [];
      andar(renascer);
      continue;
    }

    const assustados = new Set(
      fantasmas.filter((fantasma) => fantasma.assustado).map((fantasma) => chaveDaPosicao(fantasma.posicao)),
    );
    const perseguicao = caminhoAteOMaisProximo(atual, assustados, existe, { distanciaMaxima: distanciaDePerseguicao });

    // Com um fantasma por perto, ele refaz o caminho a cada passo desviando dos
    // quadradinhos em volta dos fantasmas; sem saída, foge para o mais longe deles.
    const perigosos = fantasmasMatam
      ? fantasmas.filter((fantasma) => fantasma.estado === "normal" && !fantasma.assustado)
      : [];
    const emPerigo = perigosos.some(
      (fantasma) => distanciaEmPassos(fantasma.posicao, posicaoDoPasso(atual)) <= DISTANCIA_DE_PERIGO,
    );

    let proximo;
    if (perseguicao?.length) {
      proximo = perseguicao[0];
      plano = [];
    } else if (emPerigo && verdes.size > 0) {
      const perigo = new Set(perigosos.flatMap((fantasma) => [fantasma.posicao, ...vizinhosDe(fantasma.posicao)]).map(chaveDaPosicao));
      const seguro = new Set([...existe].filter((chave) => !perigo.has(chave)));
      const desvio = caminhoAteOMaisProximo(atual, verdes, seguro);
      proximo = desvio?.[0] ?? fugir(atual, perigosos);
      plano = [];
    } else if (verdes.size > 0) {
      if (plano.length === 0) plano = caminhoAteOMaisProximo(atual, verdes, existe);
      if (!plano) throw new Error("Sobrou um dia com contribuições que o Pac-Man não consegue alcançar");
      proximo = plano.shift();
    } else {
      break;
    }

    andar(proximo);
  }

  return {
    passos,
    fruta,
    pastilhas,
    fantasmasComidos,
    mortes,
    fantasmas: fantasmas
      .filter(({ estados }) => estados.some((estado) => estado !== "inativo"))
      .map(({ nome, posicoes, estados }) => ({ nome, posicoes, estados })),
  };

  // O vizinho que fica mais longe do fantasma mais próximo.
  function fugir(atual, perigosos) {
    const opcoes = vizinhosDe(posicaoDoPasso(atual)).filter((posicao) => existe.has(chaveDaPosicao(posicao)));
    const folga = (posicao) => Math.min(...perigosos.map((fantasma) => distanciaEmPassos(fantasma.posicao, posicao)));
    const melhor = opcoes.reduce((escolhido, opcao) => (folga(opcao) > folga(escolhido) ? opcao : escolhido));
    return { semana: melhor.semana, diaDaSemana: melhor.dia };
  }

  // Coloca o Pac-Man numa posição, come o que tiver lá e move os fantasmas.
  function andar({ semana, diaDaSemana }, estado = "vivo") {
    const come = estado === "vivo" && verdes.delete(chaveDe(semana, diaDaSemana));
    if (come) pontos += quantidades.get(chaveDe(semana, diaDaSemana));
    passos.push({ semana, diaDaSemana, come, estado, pontos });
    atualizarFantasmas(passos.length - 1);
  }

  // Um fantasma normal pegou o Pac-Man: ele perde metade dos pontos e todos os
  // fantasmas voltam para casa e entram de novo, cada um no seu tempo, depois
  // que ele renascer.
  function morrer(passo) {
    pontos = Math.floor(pontos / 2);
    passos[passo].pontos = pontos;
    passos[passo].estado = "morrendo";
    morrendoAte = passo + PASSOS_MORRENDO;
    sustoAte = -1;
    mortes.push({ passo });
    if (mortes.length >= VIDAS) {
      fimDeJogo = true;
      return;
    }
    for (const fantasma of fantasmas) {
      fantasma.posicao = fantasma.casa;
      fantasma.direcao = { semana: 0, dia: 0 };
      fantasma.estado = "inativo";
      fantasma.assustado = false;
      fantasma.entraEm = morrendoAte + 1 + fantasma.atraso;
    }
  }

  function atualizarFantasmas(passo) {
    const pacman = { semana: passos[passo].semana, dia: passos[passo].diaDaSemana };
    const anterior = passo > 0 ? { semana: passos[passo - 1].semana, dia: passos[passo - 1].diaDaSemana } : pacman;
    const andou = { semana: pacman.semana - anterior.semana, dia: pacman.dia - anterior.dia };
    const direcaoDoPacman = andou.semana || andou.dia ? andou : { semana: 1, dia: 0 };
    const blinky = fantasmas.find((fantasma) => fantasma.nome === "blinky").posicao;

    // Comer uma pastilha assusta quem já está na grade, e eles dão meia-volta.
    if (passos[passo].come && ehPastilha.has(chaveDaPosicao(pacman))) {
      sustoAte = passo + DURACAO_DO_SUSTO;
      for (const fantasma of fantasmas) {
        if (fantasma.estado !== "normal") continue;
        fantasma.assustado = true;
        fantasma.direcao = { semana: -fantasma.direcao.semana, dia: -fantasma.direcao.dia };
      }
    }
    if (passo >= sustoAte) {
      for (const fantasma of fantasmas) fantasma.assustado = false;
    }

    let pegou = false;
    for (const fantasma of fantasmas) {
      const ondeEstava = fantasma.posicao;
      if (passo === fantasma.entraEm) {
        fantasma.estado = "normal";
      } else if (fantasma.estado === "olhos") {
        // Os olhos voltam para a casa do fantasma sem parar e lá ele renasce normal.
        mover(fantasma, fantasma.casa, existe);
        if (chaveDaPosicao(fantasma.posicao) === chaveDaPosicao(fantasma.casa)) fantasma.estado = "normal";
      } else if (fantasma.estado === "normal" && andaNestePasso(passo, fantasma.assustado)) {
        if (fantasma.assustado) {
          mover(fantasma, pacman, existe, { fugir: true });
        } else {
          const alvo = alvoDoFantasma(fantasma.nome, { pacman, direcaoDoPacman, blinky, fantasma: fantasma.posicao });
          mover(fantasma, alvo, existe);
        }
      }

      // O Pac-Man come o fantasma assustado se os dois caem no mesmo quadradinho
      // ou se cruzam no meio do caminho trocando de lugar.
      const mesmoLugar = chaveDaPosicao(fantasma.posicao) === chaveDaPosicao(pacman);
      const cruzaram =
        chaveDaPosicao(fantasma.posicao) === chaveDaPosicao(anterior) &&
        chaveDaPosicao(ondeEstava) === chaveDaPosicao(pacman);
      if (fantasma.assustado && (mesmoLugar || cruzaram)) {
        fantasma.estado = "olhos";
        fantasma.assustado = false;
        fantasmasComidos.push({ passo, nome: fantasma.nome });
      } else if (fantasmasMatam && fantasma.estado === "normal" && passos[passo].estado === "vivo" && (mesmoLugar || cruzaram)) {
        pegou = true;
      }

      fantasma.posicoes.push(fantasma.posicao);
      fantasma.estados.push(estadoVisivel(fantasma, sustoAte - passo));
    }
    // Os fantasmas ainda aparecem no passo em que pegam o Pac-Man; somem no seguinte.
    if (pegou) morrer(passo);
  }
}

function posicaoDoPasso({ semana, diaDaSemana }) {
  return { semana, dia: diaDaSemana };
}

function vizinhosDe({ semana, dia }) {
  return DIRECOES.map((direcao) => ({ semana: semana + direcao.semana, dia: dia + direcao.dia }));
}

function distanciaEmPassos(a, b) {
  return Math.abs(a.semana - b.semana) + Math.abs(a.dia - b.dia);
}

function estadoVisivel(fantasma, passosDeSustoRestantes) {
  if (!fantasma.assustado) return fantasma.estado;
  return passosDeSustoRestantes <= PASSOS_PISCANDO ? "piscando" : "assustado";
}

// Anda um quadradinho para o vizinho mais perto do alvo, ou mais longe dele
// quando está fugindo. Como no jogo, o fantasma não dá meia-volta, a não ser
// que não tenha outra saída.
function mover(fantasma, alvo, existe, { fugir = false } = {}) {
  const vizinhos = DIRECOES.map((direcao) => ({
    direcao,
    posicao: { semana: fantasma.posicao.semana + direcao.semana, dia: fantasma.posicao.dia + direcao.dia },
  })).filter(({ posicao }) => existe.has(chaveDaPosicao(posicao)));

  const semVoltar = vizinhos.filter(
    ({ direcao }) => direcao.semana !== -fantasma.direcao.semana || direcao.dia !== -fantasma.direcao.dia,
  );
  const opcoes = semVoltar.length > 0 ? semVoltar : vizinhos;
  if (opcoes.length === 0) return;

  const sinal = fugir ? -1 : 1;
  const escolhido = opcoes.reduce((melhor, opcao) =>
    sinal * distancia2(opcao.posicao, alvo) < sinal * distancia2(melhor.posicao, alvo) ? opcao : melhor,
  );
  fantasma.posicao = escolhido.posicao;
  fantasma.direcao = escolhido.direcao;
}

function distancia2(a, b) {
  return (a.semana - b.semana) ** 2 + (a.dia - b.dia) ** 2;
}

function diaDaSemanaDe(data) {
  return new Date(`${data}T00:00:00Z`).getUTCDay();
}

function chaveDaPosicao({ semana, dia }) {
  return `${semana},${dia}`;
}
