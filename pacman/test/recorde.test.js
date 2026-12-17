import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gerarAnimacao } from "../src/animacao.js";
import { REGRA_DO_RECORDE, atualizarRecorde, lerRecorde } from "../src/recorde.js";
import { simular } from "../src/simulacao.js";

test("o recorde só muda quando a partida come mais commits", () => {
  const anterior = { commits: 130, data: "2026-12-11", regra: REGRA_DO_RECORDE };
  assert.deepEqual(atualizarRecorde(anterior, 120, "2026-12-12"), anterior);
  assert.deepEqual(atualizarRecorde(anterior, 130, "2026-12-12"), anterior);
  assert.deepEqual(atualizarRecorde(anterior, 131, "2026-12-12"), { commits: 131, data: "2026-12-12", regra: REGRA_DO_RECORDE });
  assert.deepEqual(atualizarRecorde(null, 7, "2026-12-12"), { commits: 7, data: "2026-12-12", regra: REGRA_DO_RECORDE });
});

test("um arquivo de recorde ausente ou estragado conta como sem recorde", () => {
  const pasta = mkdtempSync(join(tmpdir(), "recorde-"));
  assert.equal(lerRecorde(join(pasta, "nao-existe.json")), null);
  writeFileSync(join(pasta, "estragado.json"), "{ isso não é json");
  assert.equal(lerRecorde(join(pasta, "estragado.json")), null);
  const bom = { commits: 42, data: "2026-12-01", regra: REGRA_DO_RECORDE };
  writeFileSync(join(pasta, "bom.json"), JSON.stringify(bom));
  assert.deepEqual(lerRecorde(join(pasta, "bom.json")), bom);
  // O recorde de antes das mortes (sem "regra") é descartado.
  writeFileSync(join(pasta, "antigo.json"), JSON.stringify({ commits: 138, data: "2026-12-13" }));
  assert.equal(lerRecorde(join(pasta, "antigo.json")), null);
});

test("a animação mostra o recorde e o dia em que foi batido à direita do placar", () => {
  const semanas = [0, 1].map((semana) =>
    Array.from({ length: 7 }, (_, dia) => ({
      data: new Date(Date.UTC(2025, 0, 5 + semana * 7 + dia)).toISOString().slice(0, 10),
      quantidade: semana === 1 && dia === 3 ? 2 : 0,
      nivel: semana === 1 && dia === 3 ? 1 : 0,
    })),
  );
  const simulacao = simular({ semanas });
  assert.match(gerarAnimacao({ semanas }, simulacao, { recorde: { commits: 99, data: "2026-12-14" } }), /text-anchor="end"[^>]*>Recorde: 99 \(14\/12\/2026\)</);
  assert.ok(!gerarAnimacao({ semanas }, simulacao).includes("Recorde:"));
});
