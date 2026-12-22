import test from "node:test";
import assert from "node:assert/strict";
import {
  balancoFicha,
  bonusCriacao,
  resumoDesvantagens,
} from "./public/desvantagens.mjs";
import { calcularFicha } from "./public/ficha-social.mjs";
const resumo = (itens, ajustes = {}, atributos = [], vontade = 0) =>
  resumoDesvantagens(
    itens,
    calcularFicha({ reactionAdjustments: ajustes }),
    atributos,
    vontade,
  );

test("Adicionar uma linha não altera o saldo e 5 ou -5 dão cinco pontos", () => {
  const saldo = (itens) => balancoFicha(100, 40, bonusCriacao(itens)).saldo;
  assert.equal(saldo([]), 60);
  assert.equal(saldo([{ cost: "" }]), 60);
  assert.equal(saldo([{ cost: 5 }]), 65);
  assert.equal(saldo([{ cost: -5 }]), 65);
  assert.equal(saldo([{ cost: -5 }, { cost: 10 }]), 75);
});
test("Níveis multiplicam o custo e desvantagens adquiridas não concedem pontos", () => {
  assert.equal(
    resumo([
      { cost: -5, niveis: 3 },
      { cost: -15, adquirida: true },
    ]).total,
    -15,
  );
});
test("A referência de 45 pontos não duplica créditos nem corta uma desvantagem única", () => {
  assert.equal(resumo([{ cost: -50 }]).alerta, false);
  const r = resumo(
    [{ cost: -20 }],
    { appearance: "Feio", reputationRank: -1 },
    [
      [7, -20],
      [9, -10],
    ],
  );
  assert.deepEqual(r, { total: -20, usados: 50, alerta: true });
});
test("10 de orçamento, 5 de vantagem e 5 de desvantagem preservam o gasto", () => {
  for (const cost of [5, -5]) {
    const bonus = bonusCriacao([{ cost }, { cost: 10, adquirida: true }]);
    assert.deepEqual(balancoFicha(10, 5, bonus), {
      gastos: 5,
      custoManobras: 0,
      orcamento: 15,
      saldo: 10,
    });
  }
});
test("O aviso da campanha começa acima de 45 pontos", () => {
  assert.equal(resumo([{ cost: -40 }, { cost: -5 }]).alerta, false);
  assert.equal(resumo([{ cost: -40 }, { cost: -6 }]).alerta, true);
});
test("Manobras somam gastos uma vez e preservam o bônus de desvantagens", () => {
  const itens = [{ cost: 2 }, { cost: "0.5" }, { cost: "" }, { cost: -2 }];
  assert.deepEqual(balancoFicha(10, 5, 5, itens), {
    gastos: 7.5, orcamento: 15, saldo: 7.5, custoManobras: 2.5,
  });
});
