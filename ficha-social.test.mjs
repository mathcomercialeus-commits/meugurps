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
    assert.equal(
      pontos({
        reputationRank: rank,
        reputationPoints: -3,
        reputationGroup: 2,
        reputationFrequency: 3,
        charisma: 1,
      }),
      rank * 5 + 5,
    );
  }
});
test("Total social soma modificadores sem confundir custos com reação", () => {
  const ficha = (reactionAdjustments) => calcularFicha({ reactionAdjustments });
  const dupla = ficha({ status: 2, reputationRank: 2 });
  assert.deepEqual(dupla.reacao, [4]);
  assert.equal(dupla.social, 20);
  for (let status = -3; status <= 8; status++)
    assert.deepEqual(ficha({ status }).reacao, [status]);
  for (let reputationRank = -4; reputationRank <= 4; reputationRank++)
    assert.deepEqual(ficha({ reputationRank }).reacao, [reputationRank]);
  assert.deepEqual(ficha({ charisma: 3, melodiousVoice: true }).reacao, [5]);
  assert.deepEqual(
    [
      "Hediondo",
      "Muito feio",
      "Feio",
      "Comum",
      "Atraente",
      "Bonito",
      "Muito bonito",
    ].map((appearance) => ficha({ appearance }).reacao),
    [[-4], [-2], [-1], [0], [1], [2, 4], [2, 6]],
  );
  assert.deepEqual(
    ficha({ reputationLevel: 2, reputationGroup: 3 }).reacao,
    [2],
  );
  assert.equal(ficha({ reputationPoints: 2 }).nivelRep, null);
});
