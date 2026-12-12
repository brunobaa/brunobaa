// Desenha o gráfico de contribuições como no GitHub: uma coluna por semana,
// uma linha por dia (domingo em cima), a cor do quadradinho pelo nível e os
// nomes dos meses em cima e de alguns dias da semana à esquerda.

export const TAMANHO_CELULA = 10;
export const ESPACO_CELULA = 3;
export const MARGEM = 5;
// Espaço para os dias da semana à esquerda e para os meses em cima.
const ESPACO_DOS_DIAS = 24;
const ESPACO_DOS_MESES = 14;

const PASSO = TAMANHO_CELULA + ESPACO_CELULA;

// Altura só da grade e dos meses, sem o espaço extra embaixo.
export const ALTURA_GRADE = MARGEM * 2 + ESPACO_DOS_MESES + 7 * PASSO - ESPACO_CELULA;

// Cor dos textos em volta da grade, a mesma dos textos secundários do GitHub.
export const COR_TEXTO = {
  claro: "#57606a",
  escuro: "#8b949e",
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
// Como no GitHub, só segunda, quarta e sexta ganham nome, para não apertar.
const DIAS_COM_NOME = { 1: "Seg", 3: "Qua", 5: "Sex" };
const FONTE = `font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="9"`;

// Cores dos temas claro e escuro do GitHub, do nível 0 (sem contribuições) ao 4.
export const TEMAS = {
  claro: ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"],
  escuro: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"],
};

// Canto superior esquerdo do quadradinho de um dia, a partir da semana
// (coluna) e do dia da semana (linha, 0 = domingo).
export function posicaoDaCelula(semana, diaDaSemana) {
  return {
    x: MARGEM + ESPACO_DOS_DIAS + semana * PASSO,
    y: MARGEM + ESPACO_DOS_MESES + diaDaSemana * PASSO,
  };
}

// conteudoDaCelula(semana, diaDaSemana, dia) pode devolver elementos extras para
// dentro de cada quadradinho (como uma animação) e conteudoExtra é desenhado
// por cima da grade. tema é "claro" ou "escuro" e alturaExtra deixa um espaço
// livre embaixo da grade.
export function gerarGrade(
  { semanas },
  { tema = "claro", conteudoDaCelula = () => "", conteudoExtra = "", alturaExtra = 0 } = {},
) {
  const cores = TEMAS[tema];
  const largura = MARGEM * 2 + ESPACO_DOS_DIAS + semanas.length * PASSO - ESPACO_CELULA;
  const altura = ALTURA_GRADE + alturaExtra;

  const celulas = semanas.flatMap((dias, semana) =>
    dias.map((dia) => {
      const diaDaSemana = new Date(`${dia.data}T00:00:00Z`).getUTCDay();
      const { x, y } = posicaoDaCelula(semana, diaDaSemana);
      return `<rect x="${x}" y="${y}" width="${TAMANHO_CELULA}" height="${TAMANHO_CELULA}" rx="2" fill="${cores[dia.nivel]}"><title>${dia.data}: ${dia.quantidade}</title>${conteudoDaCelula(semana, diaDaSemana, dia)}</rect>`;
    }),
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" width="${largura}" height="${altura}">
  ${gerarRotulos(semanas, COR_TEXTO[tema])}
  ${celulas.join("\n  ")}
  ${conteudoExtra}
</svg>
`;
}

// O nome do mês fica em cima da primeira semana que começa nele. Se dois meses
// ficariam a menos de 3 semanas um do outro (o primeiro mês da grade costuma
// estar pela metade), o primeiro é pulado, como no GitHub.
export function semanasDosMeses(semanas) {
  const inicios = [];
  semanas.forEach((dias, semana) => {
    const mes = new Date(`${dias[0].data}T00:00:00Z`).getUTCMonth();
    if (inicios.at(-1)?.mes !== mes) inicios.push({ semana, mes });
  });
  return inicios
    .filter((inicio, i) => !inicios[i + 1] || inicios[i + 1].semana - inicio.semana >= 3)
    .map(({ semana, mes }) => ({ semana, nome: MESES[mes] }));
}

function gerarRotulos(semanas, cor) {
  const meses = semanasDosMeses(semanas).map(({ semana, nome }) => {
    const { x } = posicaoDaCelula(semana, 0);
    return `<text x="${x}" y="${MARGEM + ESPACO_DOS_MESES - 4}" ${FONTE} fill="${cor}">${nome}</text>`;
  });
  const dias = Object.entries(DIAS_COM_NOME).map(([diaDaSemana, nome]) => {
    const { y } = posicaoDaCelula(0, Number(diaDaSemana));
    return `<text x="${MARGEM}" y="${y + TAMANHO_CELULA - 1}" ${FONTE} fill="${cor}">${nome}</text>`;
  });
  return [...meses, ...dias].join("\n  ");
}
