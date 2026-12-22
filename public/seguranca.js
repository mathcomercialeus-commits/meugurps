import { request } from "./api.js";
export function Seguranca({ react: R, active }) {
  const h = R.createElement;
  const [data, set] = R.useState(null),
    [busy, wait] = R.useState(false),
    [notice, say] = R.useState(""),
    [invite, show] = R.useState(null);
  async function load() {
    try {
      set(await request("security"));
    } catch (e) {
      say(e.message);
    }
  }
  R.useEffect(() => {
    if (active) load();
  }, [active]);
  async function run(action, id, name) {
    if (busy) return;
    if (
      action === "suspend" &&
      !confirm(
        "Suspender " +
          name +
          " e encerrar as sessões dessa conta? Suas fichas serão mantidas.",
      )
    )
      return;
    wait(true);
    say("");
    try {
      const result = await request("security", { action, id });
      if (action === "invite") show(result);
      if (action === "revoke" && id === invite?.id) show(null);
      await load();
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  const button = (text, onClick) =>
    h(
      "button",
      {
        type: "button",
        className: "button button-outline",
        disabled: busy,
        onClick,
      },
      text,
    );
  const row = (key, label, control) =>
    h(
      "div",
      { className: "xp-info", key },
      h("span", { style: { overflowWrap: "anywhere", minWidth: 0 } }, label),
      control,
    );
  return h(
    "article",
    { className: "panel" },
    h("h2", { className: "panel-title" }, "Convites de acesso"),
    h(
      "p",
      null,
      "Cada código vale por 24 horas e permite um único cadastro. Copie antes de sair do painel e envie em particular.",
    ),
    button("Gerar convite", () => run("invite")),
    h("p", { role: "status" }, notice),
    invite &&
      data?.invites.some((i) => i.id === invite.id) &&
      h(
        "div",
        { className: "xp-info" },
        h("input", {
          "aria-label": "Código gerado",
          value: invite.code,
          readOnly: true,
          onFocus: (e) => e.target.select(),
        }),
        button("Copiar código", async () => {
          try {
            await navigator.clipboard.writeText(invite.code);
            say("Código copiado.");
          } catch {
            say("Selecione o código e copie manualmente.");
          }
        }),
      ),
    data?.invites.map((i) =>
      row(
        i.id,
        (invite?.id === i.id ? "Novo convite" : "Convite") +
          " #" +
          i.id.slice(0, 6) +
          " · vence em " +
          new Date(i.expires).toLocaleString("pt-BR"),
        button("Revogar", () => run("revoke", i.id)),
      ),
    ),
    h(
      "h2",
      { className: "panel-title", style: { marginTop: 28 } },
      "Jogadores",
    ),
    h(
      "p",
      null,
      "Até 5 fichas por jogador em todas as campanhas. Suspender encerra o acesso e preserva as fichas.",
    ),
    button("Atualizar lista", load),
    data?.players.map((p) =>
      row(
        p.id,
        p.name +
          " · " +
          p.email +
          " · " +
          p.total +
          "/5 fichas" +
          (p.suspended ? " · Suspenso" : ""),
        button(p.suspended ? "Reativar" : "Suspender", () =>
          run(p.suspended ? "resume" : "suspend", p.id, p.email),
        ),
      ),
    ),
  );
}
