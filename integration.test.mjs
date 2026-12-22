import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:" + process.env.PORT + "/api/";
function client() {
  let cookie = "";
  return async (path, body, expected = 200) => {
    const res = await fetch(base + path, {
      headers: { cookie, "Content-Type": "application/json", "X-Hexa": "1" },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(res.status, expected, path);
    if (path === "live" && !body) return res.body.getReader();
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    return res.json();
  };
}
test(
  "Mestre, jogadores, fichas, campanhas, rolagens e sessão",
  { skip: !process.env.LOCAL_TEST },
  async () => {
    const a = client(),
      b = client(),
      c = client();
    await a("auth/login", {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });
    assert.equal((await a("me")).role, "master");
    for (const user of [b, c])
      assert.equal(
        (
          await user("auth/register", {
            invite: (await a("security", { action: "invite" })).code,
            email: randomUUID() + "@example.org",
            password: randomUUID(),
            role: "master",
          })
        ).role,
        "player",
      );
    const campaign = {
      table: "campaigns",
      op: "insert",
      value: { name: "Teste" },
    };
    await b("data", campaign, 403);
    const [camp] = await a("data", campaign);
    const table = "characters";
    const legacy = {
      combat: { rd: 3, hp: 16 },
      armory: [{ type: "armor", rd: 3, inUse: true }],
    };
    const [npc] = await a("data", {
      table,
      op: "insert",
      value: { is_npc: true, data: legacy },
    });
    assert.equal(npc.data.combat.rd, 0);
    const [saved] = await a("data", {
      table,
      op: "update",
      id: npc.id,
      value: { data: legacy },
    });
    assert.deepEqual(saved.data, { ...legacy, combat: { rd: 0, hp: 16 } });
    await b("atlas", undefined, 403);
    await b("atlas", { op: "create", name: "Cidade" }, 403);
    const region = await a("atlas", { op: "create", name: randomUUID() });
    const city = await a("atlas", {
      op: "create",
      name: randomUUID(),
      parent: region.id,
    });
    await a("atlas", { op: "create", name: city.name, parent: region.id }, 409);
    await a(
      "atlas",
      { op: "create", name: "Nível inválido", parent: city.id },
      404,
    );
    await a("atlas", { op: "delete", id: region.id }, 409);
    await a("atlas", { op: "move", id: npc.id, monster: true, place: city.id });
    await a("atlas", { op: "delete", id: city.id }, 409);
    const [moved] = await a("data", { table, op: "read", id: npc.id });
    assert.equal(moved.place_id, city.id);
    assert.equal(moved.monster, true);
    assert.deepEqual(moved.data, saved.data);
    await a("atlas", { op: "move", id: npc.id, monster: false });
    await a("atlas", { op: "delete", id: city.id });
    await a("atlas", { op: "delete", id: region.id });
    const [sheet] = await b("data", {
      table,
      op: "insert",
      value: {
        campaign_id: camp.id,
        data: {
          identification: {
            name: "Teste",
            totalPoints: 999,
            experiencePoints: 999,
          },
        },
      },
    });
    const id = sheet.id;
    assert.equal(sheet.data.identification.totalPoints, 0);
    const manage = { id, action: "budget", amount: 120, version: 0 };
    await b("points", manage, 403);
    await b("points", { id, action: "claim", version: 0 }, 409);
    assert.equal((await a("points", manage)).budget, 120);
    await b("points", { ...manage, action: "grant", version: 1 }, 403);
    const [other] = await c("data", {
      table,
      op: "insert",
      value: { campaign_id: camp.id, data: sheet.data },
    });
    const award = {
      action: "award",
      amount: 8,
      version: 1,
      targets: [
        { id, version: 1 },
        { id: other.id, version: 0 },
      ],
    };
    await b("points", award, 403);
    await a(
      "points",
      { ...award, targets: [...award.targets, award.targets[0]] },
      400,
    );
    const batch = await a("points", award);
    assert.deepEqual(
      batch.map((row) => row.locked_xp),
      [8, 8],
    );
    await a(
      "points",
      { ...award, targets: [{ id, version: 2 }, award.targets[1]] },
      409,
    );
    await b("points", { id, action: "claim", version: 2 }, 409);
    await a("points", { ...award, amount: 6, targets: [{ id, version: 2 }] });
    await a("points", { id, action: "grant", version: 3, amount: 15 }, 409);
    await a("points", { id, action: "grant", version: 3, amount: 4 });
    await a("points", { id, action: "grant", version: 4, amount: 6 });
    await c("points", { id, action: "claim", version: 5 }, 409);
    const claim = { id, action: "claim", version: 5 };
    const results = await Promise.allSettled([
      b("points", claim),
      b("points", claim),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      results.find((r) => r.status === "fulfilled").value.claimed,
      10,
    );
    await b("points", { ...claim, version: 6 }, 409);
    const [stale] = await b("data", {
      table,
      op: "update",
      id,
      value: {
        data: {
          identification: {
            name: "Teste",
            totalPoints: 5000,
            experiencePoints: 1000,
          },
        },
      },
    });
    assert.equal(stale.data.identification.totalPoints, 120);
    assert.equal(stale.data.identification.experiencePoints, 10);
    assert.equal(stale.pending_xp, 0);
    assert.equal(stale.locked_xp, 4);
    await a("points", { id, action: "grant", version: 6, amount: 4 });
    assert.equal(
      (await a("points", { id, action: "cancel", version: 7 })).locked_xp,
      4,
    );
    await b("points", { id, action: "claim", version: 8 }, 409);
    await a("points", { id, action: "grant", version: 8, amount: 4 });
    assert.equal(
      (await b("points", { id, action: "claim", version: 9 })).claimed,
      14,
    );

    assert.equal((await c("data", { table, id, op: "read" })).length, 0);
    await c("data", { table, id, op: "update", value: { data: {} } }, 403);
    assert.equal(
      (await a("data", { table, id, op: "read" }))[0].campaign_id,
      camp.id,
    );
    await b("data", {
      table: "audit_logs",
      op: "insert",
      value: { character_id: id, field: "name" },
    });
    assert.equal(
      (await b("data", { table: "audit_logs", op: "read" }))[0].characters.data
        .identification.name,
      "Teste",
    );
    const stream = await a("live");
    await stream.read();
    await b("live", { event: "dice_roll", payload: { total: 12 } });
    assert.match(
      new TextDecoder().decode((await stream.read()).value),
      /dice_roll/,
    );
    await stream.cancel();
    await b("data", {
      table: "dice_rolls",
      op: "insert",
      value: { total: 12 },
    });
    assert.equal(
      (await a("data", { table: "dice_rolls", op: "read" }))[0].total,
      12,
    );
    await b("security", undefined, 403);
    await b("security", { action: "invite" }, 403);
    await b("data", { table, op: "delete", id: other.id });
    assert.equal(
      (await c("data", { table, id: other.id, op: "read" })).length,
      1,
    );
    const create = {
      table,
      op: "insert",
      value: { data: { identification: { name: "Teste de limite" } } },
    };
    for (let j = 0; j < 3; j++) await b("data", create);
    const pair = await Promise.allSettled([
      b("data", create),
      b("data", create),
    ]);
    assert.equal(pair.filter((r) => r.status === "fulfilled").length, 1);
    await b("data", create, 409);
    assert.equal((await b("data", { table, op: "read" })).length, 5);
    for (let attempt = 8; attempt <= 10; attempt++)
      await b("data", create, 409);
    await b("data", create, 429);
    const credentials = {
      email: randomUUID() + "@example.org",
      password: randomUUID(),
    };
    const d = client();
    await d("auth/register", credentials, 403);
    const revoked = await a("security", { action: "invite" });
    await a("security", { action: "revoke", id: revoked.id });
    await d("auth/register", { ...credentials, invite: revoked.code }, 403);
    const invite = (await a("security", { action: "invite" })).code;
    await d("auth/register", { ...credentials, invite });
    await client()(
      "auth/register",
      { ...credentials, invite, email: randomUUID() + "@example.org" },
      403,
    );
    const uid = (await d("me")).id;
    await a("security", { action: "suspend", id: uid });
    await d("me", undefined, 401);
    await d("auth/login", credentials, 403);
    await a("security", { action: "resume", id: uid });
    await d("auth/login", credentials);
    await b("logout", {});
    await b("me", undefined, 401);
  },
);
