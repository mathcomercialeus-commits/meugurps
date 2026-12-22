import test from "node:test";
import assert from "node:assert/strict";
import { calcularFicha } from "./public/ficha-social.mjs";
const pontos = (r) =>
  calcularFicha({ reactionAdjustments: { status: -1, ...r } }).social;
test("Aptidão Mágica 3e e Status da campanha", () => {
  assert.deepEqual(
    [0, 1, 2, 3].map(
      (magery) => calcularFicha({ identification: { magery } }).magia,
    ),
    [0, 15, 25, 35],
  );
  assert.deepEqual(
    Array.from({ length: 12 }, (_, i) => pontos({ status: i - 3 })),
    [0, 0, 0, 1, 5, 10, 15, 20, 25, 30, 35, 40],
  );
});
test("Aparência, Carisma e Voz", () => {
  assert.deepEqual(
    [
      "Hedionda",
      "Feia",
      "Sem atrativos",
      "Comum",
      "Atraente",
      "Bela",
      "Muito bela",
    ].map((appearance) => pontos({ appearance })),
    [-20, -10, -5, 0, 5, 15, 25],
  );
  assert.equal(pontos({ melodiousVoice: true, charisma: 3 }), 25);
});
test("Reputação com alcance e frequência, inclusive valores negativos", () => {
  for (const sign of [-1, 1]) {
    assert.equal(pontos({ reputationLevel: sign * 4 }), sign * 20);
    assert.equal(
      pontos({
        reputationLevel: sign * 3,
        reputationGroup: 2,
        reputationFrequency: 3,
      }),
      sign * 2,
    );
    assert.equal(pontos({ reputationLevel: sign * 4, reputationGroup: 0 }), 0);
  }
});
test("Descrição antiga não atribui pontos sem escolha do jogador", () => {
  assert.equal(
    pontos({ appearance: "Olhos azuis", reputation: "+2 na capital" }),
    0,
  );
});
test("Nomes revisados na ordem dos custos e edição da reputação", () => {
  assert.deepEqual(
    [
      "Hediondo",
      "Muito feio",
      "Feio",
      "Comum",
      "Atraente",
      "Bonito",
      "Muito bonito",
    ].map((appearance) => pontos({ appearance })),
    [-20, -10, -5, 0, 5, 15, 25],
  );
  assert.equal(pontos({ reputationLevel: 4, reputationPoints: 0 }), 0);
  assert.equal(pontos({ reputationLevel: 4, reputationPoints: -3 }), -3);
});
test("Reputação recalcula o saldo e substitui o custo antigo inclusive ao zerar", () => {
  for (let rank = -4; rank <= 4; rank++) {
    assert.equal(pontos({
      reputationRank: rank, reputationPoints: -3, reputationGroup: 2,
      reputationFrequency: 3, charisma: 1,
    }), rank * 5 + 5);
  }
});
