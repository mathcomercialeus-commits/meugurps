export async function request(path, body) {
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Hexa": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error?.message ||
        "Falha na comunicação com o servidor.",
    );
  return response.json();
}
let live = null;
const listeners = new Set();
function connect() {
  if (live) return;
  live = new EventSource("/api/live");
  live.addEventListener("new-player", (e) =>
    window.dispatchEvent(
      new CustomEvent("hexa-new-player", { detail: JSON.parse(e.data) }),
    ),
  );
  live.addEventListener("points", (e) =>
    window.dispatchEvent(
      new CustomEvent("hexa-pontos", { detail: JSON.parse(e.data) }),
    ),
  );
  live.onopen = () => window.dispatchEvent(new Event("hexa-refresh"));
  live.onmessage = (e) => {
    for (const callback of listeners) callback({ payload: JSON.parse(e.data) });
  };
}
export const channel = {
  on(type, filter, fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  send({ payload }) {
    request("live", payload).catch(console.warn);
  },
};
async function login(action, { email, password, options }) {
  try {
    const user = await request("auth/" + action, {
      email,
      password,
      name: options?.data?.name, invite:options?.data?.invite,
    });
    connect();
    return { data: { user, session: { user } } };
  } catch (error) {
    return { error };
  }
}
export const api = {
  auth: {
    async getSession() {
      const user = await request("me").catch(() => null);
      if (user) connect();
      return { data: { session: user ? { user } : null } };
    },
    signInWithPassword: (args) => login("login", args),
    signUp: (args) => login("register", args),
    async signOut() {
      live?.close();
      live = null;
      await request("logout", {});
    },
  },
  from(table) {
    const q = { table, op: "read" };
    let single = false;
    return {
      select() {
        return this;
      },
      order() {
        return this;
      },
      limit() {
        return this;
      },
      neq() {
        return this;
      },
      eq(key, value) {
        if (key === "id") q.id = value;
        return this;
      },
      single() {
        single = true;
        return this;
      },
      insert([value]) {
        Object.assign(q, { op: "insert", value });
        return this;
      },
      update(value) {
        Object.assign(q, { op: "update", value });
        return this;
      },
      delete() {
        q.op = "delete";
        return this;
      },
      then(resolve, reject) {
        return request("data", q)
          .then(
            (data) => resolve({ data: single ? data[0] : data }),
            (error) => resolve({ error }),
          )
          .catch(reject);
      },
    };
  },
};
