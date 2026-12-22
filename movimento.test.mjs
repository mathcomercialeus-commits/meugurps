import { test } from "node:test";
import assert from "node:assert/strict";
import { movimento } from "./public/movimento.mjs";
const ficha = (combat = {}, peso = 0, skills = []) =>
  movimento({
    attributes: { ht: { val: 11 } },
    combat,
    equipment: [{ weight: peso }],
    skills,
  });
test("Velocidade fracionária, deslocamento independente e arredondamento final", () => {
  const m = ficha({ speedMod: 0.75, moveMod: 2 }, 11);
  assert.deepEqual(
    [m.basica, m.velocidade, m.deslocamento, m.esquiva],
    [5.25, 6, 8, 8],
  );
  assert.equal(ficha({ moveMod: 2 }).velocidade, 5.25);
  const corrida = ficha({}, 0, [{ name: "Corrida", nh: 14 }]);
  assert.deepEqual([corrida.deslocamento, corrida.esquiva], [7, 5]);
});
test("Pesos antigos não afetam a ficha, mesmo com muitos itens", () => {
  const equipado = movimento({
    armory: [{ weight: 150, quantity: 2, inUse: true }],
    equipment: [{ weight: 50, quantity: 100 }],
  });
  assert.deepEqual(equipado, movimento({}));
});
test("Recursos temporários independentes, ferimentos e exaustão", () => {
  assert.equal(ficha({ hp: 3, hpTemporary: 8 }).esquiva, 2);
  assert.equal(
    ficha({ fatiguePhysical: 3, fatigueTemporary: 4 }).deslocamento,
    2,
  );
  assert.equal(ficha({ hp: 3, fatiguePhysical: 3 }).deslocamento, 1);
  assert.equal(ficha({ fatiguePhysical: 0 }).esquiva, 0);
  assert.equal(ficha({ hp: 4, fatiguePhysical: 4 }).deslocamento, 5);
});
