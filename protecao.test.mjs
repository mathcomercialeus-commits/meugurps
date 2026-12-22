import test from "node:test";
import assert from "node:assert/strict";
import { defesas } from "./public/protecao.mjs";
import { movimento } from "./public/movimento.mjs";
test("DP equipada entra uma vez em cada defesa e não altera a RD", () => {
  const armor = { type: "armor", rd: 5, dp: 3, inUse: true };
  const sheet = {
    armory: [
      armor,
      { type: "shield", dp: "2", inUse: true },
      { type: "armor", dp: 1, inUse: true },
      { type: "weapon", dp: 8, inUse: true },
    ],
    combat: { block: 6, parryWeapon: 8, defenseBonus: 1 },
  };
  const calcular = () => defesas(sheet, movimento(sheet));
  assert.deepEqual(calcular(), {
    armadura: 3,
    escudo: 2,
    total: 5,
    esquiva: 11,
    bloqueio: 12,
    aparar: 14,
  });
  armor.inUse = false;
  assert.equal(calcular().total, 3);
  assert.equal(armor.rd, 5);
});
test("A penalidade de ferimento afeta apenas a defesa ativa", () => {
  const sheet = {
    combat: { hp: 2 },
    armory: [{ type: "armor", inUse: true, dp: 3 }],
  };
  assert.equal(defesas(sheet, movimento(sheet)).esquiva, 5);
  assert.equal(
    defesas({ armory: [{ type: "armor", inUse: true }] }, movimento({})).total,
    0,
  );
});
