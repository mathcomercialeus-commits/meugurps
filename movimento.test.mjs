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
    [5.25, 6, 7, 7],
  );
  assert.equal(ficha({ moveMod: 2 }).velocidade, 5.25);
  const corrida = ficha({}, 0, [{ name: "Corrida", nh: 14 }]);
  assert.deepEqual([corrida.deslocamento, corrida.esquiva], [7, 5]);
});
test("Carga em kg, peso acumulado e limites de levantamento", () => {
  assert.deepEqual(
    [10, 10.1, 20, 20.1, 30, 30.1, 60, 60.1, 100].map(
      (p) => ficha({}, p).carga.penalty,
    ),
    [0, 1, 1, 2, 2, 3, 3, 4, 4],
  );
  assert.equal(
    movimento({ armory: [{ weight: 6, quantity: 2 }] }).deslocamento,
    4,
  );
  assert.equal(ficha({}, 151).deslocamento, 0);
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
