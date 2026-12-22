import express from "express";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import pg from "pg";
import {
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
import { promisify } from "node:util";
const {
  DATABASE_URL,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  SESSION_SECRET,
  PORT = 3000,
  NODE_ENV,
} = process.env;
const email = ADMIN_EMAIL?.trim().toLowerCase();
if (
  !DATABASE_URL ||
  !email?.includes("@") ||
  !(ADMIN_PASSWORD?.length >= 12) ||
  ADMIN_PASSWORD.length > 512 ||
  !(SESSION_SECRET?.length >= 32)
)
  throw Error(
    "Configure DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD (12+ caracteres) e SESSION_SECRET (32+).",
  );
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const rows = async (sql, ...args) => (await pool.query(sql, args)).rows;
const first = async (...args) => (await rows(...args))[0];
const digest = (s) =>
  createHmac("sha256", SESSION_SECRET).update(s).digest("hex");
const hash = async (p, s = randomBytes(16).toString("hex")) =>
  s + ":" + (await promisify(scrypt)(p, s, 64)).toString("hex");
await rows(`
create schema if not exists hexa;
create table if not exists hexa.users(id uuid primary key,email text unique not null,name text not null,password text not null,master boolean not null default false);
alter table hexa.users add column if not exists suspended boolean not null default false;
create table if not exists hexa.invites(id uuid primary key, token text unique not null, expires timestamptz not null);
create unique index if not exists one_master on hexa.users(master) where master;
create table if not exists hexa.sessions(token text primary key,uid uuid references hexa.users,expires timestamptz not null);
create table if not exists hexa.campaigns(id uuid primary key,created_by uuid references hexa.users,name text,description text,created_at timestamptz default now());
create table if not exists hexa.characters(id uuid primary key,user_id uuid references hexa.users,campaign_id uuid references hexa.campaigns on delete set null,is_npc boolean,data jsonb not null,created_at timestamptz default now(),last_edited_at timestamptz default now());
create table if not exists hexa.logs(id uuid primary key,user_id uuid references hexa.users,character_id uuid references hexa.characters on delete cascade,entry jsonb,created_at timestamptz default now());
create table if not exists hexa.rolls(id uuid primary key,user_id uuid references hexa.users,entry jsonb,created_at timestamptz default now());
create table if not exists hexa.places(
 id uuid primary key, parent_id uuid references hexa.places(id) on delete restrict,
 name text not null check(length(trim(name)) between 1 and 90)
);
create unique index if not exists region_name on hexa.places(lower(name)) where parent_id is null;
create unique index if not exists city_name on hexa.places(parent_id,lower(name)) where parent_id is not null;
alter table hexa.characters add column if not exists place_id uuid references hexa.places(id) on delete restrict;
alter table hexa.characters add column if not exists monster boolean not null default false;
alter table hexa.characters add column if not exists locked_xp integer not null default 0;
alter table hexa.characters add column if not exists pending_xp integer not null default 0;
alter table hexa.characters add column if not exists xp_version integer not null default 0;
create index if not exists character_owner on hexa.characters(user_id);
create index if not exists rolls_recent on hexa.rolls(created_at desc);
create index if not exists logs_recent on hexa.logs(created_at desc);
-- Corrige apenas a RD base herdada do antigo modelo de NPC.
update hexa.characters set data=jsonb_set(data,'{combat,rd}','0'::jsonb)
where is_npc and data #>> '{combat,rd}' = '3';
delete from hexa.sessions where expires<=now();`);
const master = await first("select * from hexa.users where master");
if (!master)
  await rows(
    "insert into hexa.users values($1,$2,'Mestre',$3,true)",
    randomUUID(),
    email,
    await hash(ADMIN_PASSWORD),
  );
else if (
  master.email !== email ||
  master.password !==
    (await hash(ADMIN_PASSWORD, master.password.split(":")[0]))
) {
  await rows(
    "update hexa.users set email=$1,password=$2 where master",
    email,
    await hash(ADMIN_PASSWORD),
  );
  await rows("delete from hexa.sessions where uid=$1", master.id);
}
const app = express(),
  streams = new Set();
app.set("trust proxy", 1);
app.get("/health", async (req, res) => {
  await rows("select 1");
  res.sendStatus(200);
});
function throttle(limit, windowMs, account = false) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    ...(account
      ? { keyGenerator: (req) => req.user.id, skip: (req) => req.user.master }
      : {}),
    handler: (req, res) =>
      fail(
        res,
        "Muitas solicitações. Aguarde um pouco e tente novamente.",
        429,
      ),
  });
}
app.use(express.static("public", { maxAge: 0 }), cookieParser());
app.use(
  "/api",
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!req.is("application/json") || req.get("x-hexa") !== "1")
    )
      return res.sendStatus(403);
    next();
  },
  throttle(600, 60000),
);
const fail = (res, message, status = 400) =>
  res.status(status).json({ error: { message } });
const cookie = {
  httpOnly: true,
  secure: NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};
const profile = ({ id, email, name, master }) => ({
  id,
  email,
  name,
  role: master ? "master" : "player",
});
app.post(
  "/api/auth/:action",
  throttle(35, 600000),
  express.json({ limit: "8kb", inflate: false }),
  async (req, res) => {
    const { password, name } = req.body,
      mail = String(req.body.email || "")
        .trim()
        .toLowerCase();
    if (
      mail.length > 254 ||
      !/^\S+@\S+\.\S+$/.test(mail) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 512
    )
      return fail(
        res,
        "Confira o e-mail e use uma senha de 8 a 512 caracteres.",
      );
    let u;
    if (req.params.action === "register") {
      const invite = digest(String(req.body.invite || "").trim());
      const invalid = () =>
        fail(
          res,
          "Convite inválido, expirado ou já usado. Peça outro ao mestre.",
          403,
        );
      if (
        !(await first(
          "select 1 from hexa.invites where token=$1 and expires>now()",
          invite,
        ))
      )
        return invalid();
      try {
        u = await first(
          `with used as (delete from hexa.invites where token=$5 and expires>now() returning id)
           insert into hexa.users(id,email,name,password) select $1,$2,$3,$4 from used returning *`,
          randomUUID(),
          mail,
          String(name || mail.split("@")[0]).slice(0, 100),
          await hash(password),
          invite,
        );
      } catch (err) {
        if (err.code === "23505") return fail(res, "E-mail já cadastrado.");
        throw err;
      }
      if (!u) return invalid();
    } else {
      u = await first("select * from hexa.users where email=$1", mail);
      const check = await hash(password, u?.password.split(":")[0]);
      if (!u || !timingSafeEqual(Buffer.from(check), Buffer.from(u.password)))
        return fail(res, "E-mail ou senha incorretos.", 401);
    }
    if (u.suspended) return fail(res, "Conta suspensa pelo mestre.", 403);
    const token = randomBytes(32).toString("hex");
    await rows(
      "insert into hexa.sessions values($1,$2,now()+interval '7 days')",
      digest(token),
      u.id,
    );
    res
      .cookie("hexa", token, { ...cookie, maxAge: 604800000 })
      .json(profile(u));
  },
);
app.use("/api", async (req, res, next) => {
  req.token = digest(req.cookies.hexa || "");
  req.user = await first(
    "select u.id,email,name,master,expires from hexa.users u join hexa.sessions s on u.id=s.uid where token=$1 and expires>now() and not u.suspended",
    req.token,
  );
  if (!req.user) return fail(res, "Entre novamente.", 401);
  next();
});
app.use("/api", throttle(180, 60000, true), (req, res, next) =>
  express.json({
    limit: req.path === "/data" ? "3mb" : "64kb",
    inflate: false,
  })(req, res, next),
);
app.use("/api/security", (req, res, next) =>
  req.user.master ? next() : fail(res, "Área exclusiva do mestre.", 403),
);
app.get("/api/security", async (req, res) => {
  const players =
    await rows(`select u.id,u.name,u.email,u.suspended,count(c.id)::int as total
    from hexa.users u left join hexa.characters c on c.user_id=u.id
    where not u.master group by u.id order by u.name`);
  const invites = await rows(
    "select id,expires from hexa.invites where expires>now() order by expires desc",
  );
  res.json({ players, invites });
});
app.post("/api/security", async (req, res) => {
  const { action, id } = req.body;
  if (action === "invite") {
    const code = randomBytes(18).toString("base64url");
    await rows("delete from hexa.invites where expires<=now()");
    const row = await first(
      "insert into hexa.invites values($1,$2,now()+interval '24 hours') returning id,expires",
      randomUUID(),
      digest(code),
    );
    return res.json({ ...row, code });
  }
  if (action === "revoke") {
    await rows("delete from hexa.invites where id=$1", id);
    return res.json({});
  }
  if (!["suspend", "resume"].includes(action))
    return fail(res, "Operação inválida.");
  const suspended = action === "suspend";
  const changed = await first(
    `with updated as (update hexa.users set suspended=$2 where id=$1 and not master returning id),
    ended as (delete from hexa.sessions where uid in (select id from updated) returning uid)
    select id from updated`,
    id,
    suspended,
  );
  if (!changed) return fail(res, "Jogador não encontrado.", 404);
  for (const stream of streams) if (stream.uid === changed.id) stream.end();
  res.json(changed);
});
app.get("/api/me", (req, res) => res.json(profile(req.user)));
app.post("/api/logout", async (req, res) => {
  await rows("delete from hexa.sessions where token=$1", req.token);
  for (const s of streams) if (s.token === req.token) s.end();
  res.clearCookie("hexa", cookie).json({});
});
app.get("/api/live", (req, res) => {
  if ([...streams].filter((s) => s.uid === req.user.id).length >= 6)
    return fail(res, "Feche outra aba do jogo para reconectar.", 429);
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.write(": conectado\n\n");
  res.token = req.token;
  res.uid = req.user.id;
  res.master = req.user.master;
  streams.add(res);
  const timer = setInterval(
    () =>
      Date.now() >= req.user.expires.getTime()
        ? res.end()
        : res.write(": ping\n\n"),
    20000,
  );
  res.on("close", () => {
    clearInterval(timer);
    streams.delete(res);
  });
});
const validDice = (dice) =>
  Array.isArray(dice) && dice.length <= 30 && dice.every(Number.isFinite);
function validRoll(v) {
  return (
    Number.isFinite(v?.total) &&
    [
      v.character_name,
      v.test_name,
      v.detail,
      v.result_type,
      v.id,
      v.created_at,
    ].every((t) => t == null || typeof t === "string") &&
    (v.rolls == null || validDice(v.rolls))
  );
}
function validLiveRoll(v) {
  return (
    typeof v?.label === "string" &&
    typeof v.characterName === "string" &&
    Number.isInteger(v.diceCount) &&
    v.diceCount >= 1 &&
    v.diceCount <= 30 &&
    Number.isInteger(v.diceSides) &&
    v.diceSides >= 2 &&
    v.diceSides <= 1000 &&
    validDice(v.predeterminedRolls) &&
    (v.repeatGroups == null ||
      (Array.isArray(v.repeatGroups) &&
        v.repeatGroups.length <= 20 &&
        v.repeatGroups.every(validDice))) &&
    [v.modifier, v.targetNH].every((n) => n == null || Number.isFinite(n))
  );
}
app.post("/api/live", throttle(75, 60000, true), (req, res) => {
  const { event, payload, senderId } = req.body;
  if (
    ![
      "dice_roll",
      "dice_roll_live",
      ...(req.user.master
        ? ["timer_sync", "section_lock", "dice_history_clear"]
        : []),
    ].includes(event) ||
    (event === "dice_roll" && !validRoll(payload)) ||
    (event === "dice_roll_live" && !validLiveRoll(payload)) ||
    JSON.stringify(req.body).length > 16384
  )
    return res.sendStatus(403);
  for (const s of streams)
    if (s.token !== req.token)
      s.write("data: " + JSON.stringify({ event, payload, senderId }) + "\n\n");
  res.json({});
});
app.use("/api/atlas", (req, res, next) =>
  req.user.master ? next() : fail(res, "Área exclusiva do mestre.", 403),
);
app.get("/api/atlas", async (req, res) =>
  res.json(await rows("select * from hexa.places order by lower(name)")),
);
app.post("/api/atlas", async (req, res) => {
  const { op, id, parent = null, place = null, monster } = req.body;
  const name = String(req.body.name || "").trim();
  if (["create", "rename"].includes(op) && (!name || name.length > 90))
    return fail(res, "Informe um nome de até 90 caracteres.");
  try {
    let result;
    if (op === "create")
      result = await first(
        "insert into hexa.places(id,parent_id,name) select $1,$2,$3 where $2::uuid is null or exists(select 1 from hexa.places where id=$2 and parent_id is null) returning *",
        randomUUID(),
        parent,
        name,
      );
    if (op === "rename")
      result = await first(
        "update hexa.places set name=$2 where id=$1 returning *",
        id,
        name,
      );
    if (op === "delete")
      result = await first(
        "delete from hexa.places where id=$1 returning id",
        id,
      );
    if (op === "move" && typeof monster === "boolean")
      result = await first(
        "update hexa.characters set place_id=$2,monster=$3 where id=$1 and is_npc returning id,place_id,monster",
        id,
        place,
        monster,
      );
    if (!result)
      return fail(res, "Ficha ou local indisponível. Atualize a página.", 404);
    res.json(result);
  } catch (err) {
    if (err.code === "23505")
      return fail(res, "Esse nome já existe neste local.", 409);
    if (err.code === "23503" || err.code === "23001")
      return fail(
        res,
        op === "delete"
          ? "Mova as fichas e remova as cidades antes de excluir este local."
          : "Local indisponível. Atualize a página.",
        409,
      );
    throw err;
  }
});
const pointFields = `id,user_id,locked_xp,pending_xp,xp_version,
  data#>'{identification,totalPoints}' as budget,
  data#>'{identification,experiencePoints}' as claimed`;
app.get("/api/points", async (req, res) => {
  res.json(
    await rows(
      "select " +
        pointFields +
        " from hexa.characters where not is_npc and ($1 or user_id=$2)",
      req.user.master,
      req.user.id,
    ),
  );
});
app.post("/api/points", async (req, res) => {
  const { id, action, amount, version } = req.body;
  const { master, id: uid } = req.user;
  if (!Number.isSafeInteger(version) || version < 0)
    return fail(res, "Atualize a ficha.");
  let result;
  if (action === "award") {
    if (!master) return fail(res, "Somente o mestre pode atribuir XP.", 403);
    const { targets } = req.body;
    if (
      !Array.isArray(targets) ||
      !targets.length ||
      targets.some(
        (t) =>
          !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(t?.id) ||
          !Number.isSafeInteger(t.version) ||
          t.version < 0,
      ) ||
      new Set(targets.map((t) => t.id)).size !== targets.length ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1000000
    )
      return fail(res, "Confira a seleção e a quantidade de XP.");
    // Lock in a stable order and credit only if every selected sheet is current.
    result = await rows(
      `with eligible as (
        select c.id from hexa.characters c
        join jsonb_to_recordset($1::jsonb) as t(id uuid, version bigint)
          on c.id=t.id and c.xp_version=t.version
        where not c.is_npc and c.locked_xp::bigint+c.pending_xp+$2::int <= 2147483647
        order by c.id for update of c
      )
      update hexa.characters set locked_xp=locked_xp+$2, xp_version=xp_version+1
      where id in (select id from eligible) and (select count(*) from eligible)=$3
      returning ${pointFields}`,
      JSON.stringify(targets),
      amount,
      targets.length,
    );
    if (!result.length)
      return fail(
        res,
        "Uma ficha mudou. Nenhum XP atribuído. Confira e tente novamente.",
        409,
      );
  } else if (action === "claim") {
    result = await first(
      `update hexa.characters set
   data=jsonb_set(data,'{identification,experiencePoints}',to_jsonb(coalesce((data#>>'{identification,experiencePoints}')::numeric,0)+pending_xp)),
   pending_xp=0,xp_version=xp_version+1
   where id=$1 and user_id=$2 and not is_npc and pending_xp>0 and xp_version=$3
   returning ${pointFields}`,
      id,
      uid,
      version,
    );
  } else {
    if (!master) return fail(res, "Somente o mestre pode liberar pontos.", 403);
    if (!["budget", "grant", "cancel"].includes(action))
      return fail(res, "Operação inválida.");
    if (
      action !== "cancel" &&
      (!Number.isSafeInteger(amount) ||
        amount < (action === "grant" ? 1 : 0) ||
        amount > (action === "grant" ? 2147483647 : 1000000))
    )
      return fail(res, "Informe um número inteiro válido.");
    if (action === "budget")
      result = await first(
        `update hexa.characters set
 data=jsonb_set(data,'{identification}',coalesce(data->'identification','{}'::jsonb)||jsonb_build_object('totalPoints',$3::integer)),
 xp_version=xp_version+1 where id=$1 and not is_npc and xp_version=$2 returning ${pointFields}`,
        id,
        version,
        amount,
      );
    else
      result = await first(
        `update hexa.characters set
 locked_xp=case when $3::integer=0 then locked_xp+pending_xp else locked_xp-$3 end,
 pending_xp=case when $3=0 then 0 else pending_xp+$3 end,
 xp_version=xp_version+1 where id=$1 and not is_npc and xp_version=$2
 and locked_xp >= $3 and ($3>0 or pending_xp>0) returning ${pointFields}`,
        id,
        version,
        action === "cancel" ? 0 : amount,
      );
  }
  if (!result)
    return fail(
      res,
      "Nenhuma autorização disponível ou saldo alterado. Confira os pontos e tente novamente.",
      409,
    );
  for (const client of streams) {
    const visible = client.master
      ? result
      : [result].flat().filter((row) => row.user_id === client.uid);
    if (client.master || visible.length)
      client.write("event: points\ndata: " + JSON.stringify(visible) + "\n\n");
  }
  res.json(result);
});
const createLimit = throttle(10, 3600000, true);
const eventLimit = throttle(1200, 86400000, true);
const writeLimit = throttle(60, 60000, true);
app.post(
  "/api/data",
  (req, res, next) => {
    const { table, op, value } = req.body;
    if (op === "read") return next();
    if (
      ["dice_rolls", "audit_logs"].includes(table) &&
      Buffer.byteLength(JSON.stringify(value ?? {})) > 16384
    )
      return fail(res, "Registro muito grande.", 413);
    if (op === "insert" && ["dice_rolls", "audit_logs"].includes(table)) {
      if (table === "dice_rolls" && !validRoll(value))
        return fail(res, "Rolagem inválida.");
      if (
        table === "audit_logs" &&
        [
          value?.field,
          value?.new_value?.summary,
          value?.old_value?.summary,
        ].some((t) => t != null && typeof t !== "string")
      )
        return fail(res, "Registro inválido.");
      return eventLimit(req, res, next);
    }
    if (table === "characters" && op === "insert")
      return createLimit(req, res, next);
    if (table === "characters" && op === "update")
      return writeLimit(req, res, next);
    next();
  },
  async (req, res) => {
    const { table, op, id = null, value: v = {} } = req.body,
      { id: u, master: m } = req.user;
    let data;
    if (table === "characters") {
      const where = " where ($1 or user_id=$2) and id=$3";
      if (op === "read")
        data = await rows(
          "select * from hexa.characters where ($1 or user_id=$2) and ($3::uuid is null or id=$3) order by last_edited_at desc",
          m,
          u,
          id,
        );
      if (!m && ["insert", "update"].includes(op)) {
        const sheet = v?.data;
        const object = (x) => x && typeof x === "object" && !Array.isArray(x);
        if (
          !object(sheet) ||
          (sheet.identification != null && !object(sheet.identification)) ||
          ["name", "player", "world", "archetype"].some(
            (key) =>
              sheet.identification?.[key] != null &&
              typeof sheet.identification[key] !== "string",
          ) ||
          [
            "skills",
            "spells",
            "armory",
            "advantages",
            "disadvantages",
            "equipment",
            "specialManeuvers",
          ].some(
            (key) =>
              sheet[key] != null &&
              (!Array.isArray(sheet[key]) ||
                sheet[key].length > 2000 ||
                !sheet[key].every(object)),
          )
        )
          return fail(res, "Formato da ficha inválido.");
        if (op === "insert") sheet.lockedSections = {};
        sheet.isNpc = false;
      }
      if (op === "insert" && !v.is_npc && v.data) {
        v.data.identification = {
          ...v.data.identification,
          totalPoints: 0,
          experiencePoints: 0,
        };
      }
      if (op === "insert" && v.is_npc && v.data?.combat) v.data.combat.rd = 0;
      if (op === "insert" && (m || !v.is_npc)) {
        const db = await pool.connect();
        try {
          await db.query("begin");
          if (!m) {
            // Serialize concurrent creations across sessions and server instances.
            await db.query("select id from hexa.users where id=$1 for update", [
              u,
            ]);
            const count = await db.query(
              "select count(*)::int as total from hexa.characters where user_id=$1",
              [u],
            );
            if (count.rows[0].total >= 5) {
              await db.query("rollback");
              return fail(
                res,
                "Você atingiu o limite de 5 fichas por jogador, somando todas as campanhas.",
                409,
              );
            }
          }
          data = (
            await db.query(
              "insert into hexa.characters(id,user_id,campaign_id,is_npc,data,place_id,monster) values($1,$2,$3,$4,$5,$6,$7) returning *",
              [
                randomUUID(),
                u,
                v.campaign_id,
                !!v.is_npc,
                v.data,
                m && v.is_npc ? v.place_id || null : null,
                !!(m && v.is_npc && v.monster),
              ],
            )
          ).rows;
          await db.query("commit");
        } catch (error) {
          await db.query("rollback");
          throw error;
        } finally {
          db.release();
        }
      }
      if (op === "insert" && data?.[0] && !data[0].is_npc)
        for (const client of streams)
          if (client.master && client.uid !== u)
            client.write(
              "event: new-player\ndata: " +
                JSON.stringify({ id: data[0].id }) +
                "\n\n",
            );
      if (op === "update") {
        const old = await first(
          "select * from hexa.characters" + where,
          m,
          u,
          id,
        );
        if (old) {
          // Uma aba anterior à correção pode reenviar a RD antiga.
          if (old.is_npc && v.data?.combat && String(v.data.combat.rd) === "3")
            v.data.combat.rd = 0;
          if (!m) {
            v.data.lockedSections = old.data.lockedSections || {};
            for (const [key, locked] of Object.entries(v.data.lockedSections))
              if (locked) v.data[key] = old.data[key];
          }
          // Ordinary saves, including stale tabs, cannot grant or spend XP.
          if (!old.is_npc) {
            v.data.identification = {
              ...v.data.identification,
              totalPoints: old.data.identification?.totalPoints ?? 100,
              experiencePoints: old.data.identification?.experiencePoints ?? 0,
            };
          }
          data = await rows(
            "update hexa.characters set data=$4,campaign_id=$5,last_edited_at=now()" +
              where +
              " and data=$6 returning *",
            m,
            u,
            id,
            v.data,
            Object.hasOwn(v, "campaign_id") ? v.campaign_id : old.campaign_id,
            old.data,
          );
          if (!data.length)
            return fail(
              res,
              "Ficha alterada. Recarregue antes de salvar.",
              409,
            );
        }
      }
      if (op === "delete")
        data = await rows(
          "delete from hexa.characters" + where + " returning id",
          m,
          u,
          id,
        );
    }
    if (table === "campaigns") {
      if (op === "read")
        data = await rows(
          "select * from hexa.campaigns order by created_at desc",
        );
      if (m && op === "insert")
        data = await rows(
          "insert into hexa.campaigns(id,created_by,name,description) values($1,$2,$3,$4) returning *",
          randomUUID(),
          u,
          v.name,
          v.description,
        );
      if (m && op === "update")
        data = await rows(
          "update hexa.campaigns set name=$1,description=coalesce($2,description) where id=$3 returning *",
          v.name,
          v.description,
          id,
        );
      if (m && op === "delete")
        data = await rows(
          "delete from hexa.campaigns where id=$1 returning id",
          id,
        );
    }
    if (table === "audit_logs") {
      if (op === "insert")
        data = await rows(
          "insert into hexa.logs(id,user_id,character_id,entry) select $1,$2,id,$3 from hexa.characters where id=$4 and ($5 or user_id=$2) returning id",
          randomUUID(),
          u,
          v,
          v.character_id,
          m,
        );
      if (op === "read")
        data = (
          await rows(
            "select l.*,jsonb_build_object('data',jsonb_build_object('identification',jsonb_build_object('name',c.data#>>'{identification,name}')),'user_id',c.user_id) as characters from hexa.logs l join hexa.characters c on c.id=l.character_id where ($1 or c.user_id=$2) order by l.created_at desc limit 40",
            m,
            u,
          )
        ).map(({ entry, ...row }) => ({ ...entry, ...row }));
    }
    if (table === "dice_rolls") {
      if (op === "read")
        data = (
          await rows(
            "select * from hexa.rolls order by created_at desc limit 40",
          )
        ).map(({ entry, ...row }) => ({ ...entry, ...row }));
      if (op === "insert")
        data = await rows(
          "insert into hexa.rolls(id,user_id,entry) values($1,$2,$3) returning id",
          randomUUID(),
          u,
          v,
        );
      if (m && op === "delete") {
        await rows("delete from hexa.rolls");
        data = [];
      }
    }
    if (!data) return fail(res, "Operação não permitida.", 403);
    res.json(data);
  },
);
app.use((err, req, res, next) => {
  if (err.status === 413)
    return fail(res, "Arquivo ou registro acima do limite.", 413);
  console.error(err.code || err.name);
  fail(res, "Não foi possível concluir a operação.", err.status || 500);
});
app.listen(PORT, () => console.log("HEXAEDRO ativo", PORT));
