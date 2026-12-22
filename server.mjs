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
  express.json({ limit: "3mb" }),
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
  rateLimit({ windowMs: 600000, limit: 35 }),
  async (req, res) => {
    const { password, name } = req.body,
      mail = String(req.body.email || "")
        .trim()
        .toLowerCase();
    if (
      !/^\S+@\S+\.\S+$/.test(mail) ||
      mail.length > 254 ||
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
      u = await first(
        "insert into hexa.users(id,email,name,password) values($1,$2,$3,$4) on conflict do nothing returning *",
        randomUUID(),
        mail,
        String(name || mail.split("@")[0]).slice(0, 100),
        await hash(password),
      );
      if (!u) return fail(res, "E-mail já cadastrado.");
    } else {
      u = await first("select * from hexa.users where email=$1", mail);
      const check = await hash(password, u?.password.split(":")[0]);
      if (!u || !timingSafeEqual(Buffer.from(check), Buffer.from(u.password)))
        return fail(res, "E-mail ou senha incorretos.", 401);
    }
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
    "select u.id,email,name,master,expires from hexa.users u join hexa.sessions s on u.id=s.uid where token=$1 and expires>now()",
    req.token,
  );
  if (!req.user) return fail(res, "Entre novamente.", 401);
  next();
});
app.get("/api/me", (req, res) => res.json(profile(req.user)));
app.post("/api/logout", async (req, res) => {
  await rows("delete from hexa.sessions where token=$1", req.token);
  for (const s of streams) if (s.token === req.token) s.end();
  res.clearCookie("hexa", cookie).json({});
});
app.get("/api/live", (req, res) => {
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
app.post(
  "/api/live",
  rateLimit({ windowMs: 60000, limit: 180 }),
  (req, res) => {
    const { event, payload, senderId } = req.body;
    if (
      ![
        "dice_roll",
        "dice_roll_live",
        ...(req.user.master
          ? ["timer_sync", "section_lock", "dice_history_clear"]
          : []),
      ].includes(event) ||
      JSON.stringify(req.body).length > 64000
    )
      return res.sendStatus(403);
    for (const s of streams)
      if (s.token !== req.token)
        s.write(
          "data: " + JSON.stringify({ event, payload, senderId }) + "\n\n",
        );
    res.json({});
  },
);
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
app.post("/api/data", async (req, res) => {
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
    if (op === "insert" && !v.is_npc && v.data) {
      v.data.identification = {
        ...v.data.identification,
        totalPoints: 0,
        experiencePoints: 0,
      };
    }
    if (op === "insert" && v.is_npc && v.data?.combat) v.data.combat.rd = 0;
    if (op === "insert" && (m || !v.is_npc))
      data = await rows(
        "insert into hexa.characters(id,user_id,campaign_id,is_npc,data,place_id,monster) values($1,$2,$3,$4,$5,$6,$7) returning *",
        randomUUID(),
        u,
        v.campaign_id,
        !!v.is_npc,
        v.data,
        m && v.is_npc ? v.place_id || null : null,
        !!(m && v.is_npc && v.monster),
      );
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
          return fail(res, "Ficha alterada. Recarregue antes de salvar.", 409);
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
          "select l.*,jsonb_build_object('data',jsonb_build_object('identification',c.data->'identification'),'user_id',c.user_id) as characters from hexa.logs l join hexa.characters c on c.id=l.character_id where ($1 or c.user_id=$2) order by l.created_at desc limit 40",
          m,
          u,
        )
      ).map(({ entry, ...row }) => ({ ...entry, ...row }));
  }
  if (table === "dice_rolls") {
    if (op === "read")
      data = (
        await rows("select * from hexa.rolls order by created_at desc limit 40")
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
});
app.use((err, req, res, next) => {
  console.error(err.code || err.name);
  fail(res, "Não foi possível concluir a operação.", err.status || 500);
});
app.listen(PORT, () => console.log("HEXAEDRO ativo", PORT));
