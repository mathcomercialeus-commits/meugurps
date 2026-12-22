import { request } from "./api.js";
export const totalFicha = (i) =>
  Number(i?.totalPoints ?? 100) + Number(i?.experiencePoints || 0);
export function usePontos(React, user, setRows, setCurrent) {
  const { useEffect, useCallback } = React;
  const apply = useCallback(
    (data) => {
      const byId = new Map([data].flat().map((p) => [p.id, p]));
      const merge = (row) => {
        const p = byId.get(row?.id);
        if (!p || row.is_npc || p.xp_version < (row.xp_version || 0))
          return row;
        return {
          ...row,
          pending_xp: p.pending_xp,
          xp_version: p.xp_version,
          data: {
            ...row.data,
            identification: {
              ...row.data.identification,
              totalPoints: p.budget ?? 100,
              experiencePoints: p.claimed ?? 0,
            },
          },
        };
      };
      setRows((rows) => rows.map(merge));
      setCurrent(merge);
    },
    [setRows, setCurrent],
  );
  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = () =>
      request("points")
        .then((data) => {
          if (active) apply(data);
        })
        .catch(() => {});
    const changed = (e) => apply(e.detail);
    window.addEventListener("hexa-pontos", changed);
    window.addEventListener("focus", refresh);
    window.addEventListener("hexa-refresh", refresh);
    refresh();
    return () => {
      active = false;
      window.removeEventListener("hexa-pontos", changed);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("hexa-refresh", refresh);
    };
  }, [user?.id, apply]);
  return apply;
}
function useOperacao(React, entry, apply) {
  const [busy, setBusy] = React.useState(false),
    [message, notify] = React.useState("");
  async function run(action, amount) {
    if (busy) return;
    setBusy(true);
    notify("");
    try {
      const result = await request("points", {
        id: entry.id,
        version: entry.xp_version || 0,
        action,
        amount,
      });
      apply(result);
      notify(
        {
          claim: "Pontos adicionados ao saldo.",
          budget: "Orçamento salvo.",
          grant: "XP autorizado. Aguardando resgate.",
          cancel: "Autorização cancelada.",
        }[action],
      );
      return true;
    } catch (e) {
      notify(e.message);
      request("points")
        .then(apply)
        .catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, run };
}
export function PontosMestre({ react: R, rows, apply }) {
  const h = R.createElement;
  const [selected, setSelected] = R.useState("");
  const entry = rows.find((row) => row.id === selected) || rows[0];
  return h(
    "article",
    { className: "painel-xp" },
    h("p", { className: "panel-title" }, "Orçamento e XP dos jogadores"),
    !entry
      ? h(
          "p",
          null,
          "Nenhuma ficha de jogador nesta seleção. Confira o filtro de campanha.",
        )
      : h(
          R.Fragment,
          null,
          h(
            "label",
            null,
            "Personagem",
            h(
              "select",
              { value: entry.id, onChange: (e) => setSelected(e.target.value) },
              rows.map((row) => {
                const i = row.data.identification || {};
                return h(
                  "option",
                  { key: row.id, value: row.id },
                  (i.name || "Sem nome") +
                    " · " +
                    (i.player || "Jogador") +
                    (row.pending_xp
                      ? " · " + row.pending_xp + " XP pendentes"
                      : ""),
                );
              }),
            ),
          ),
          h(EditarPontos, { react: R, entry, apply, key: entry.id }),
        ),
  );
}
function EditarPontos({ react: R, entry, apply }) {
  const h = R.createElement,
    { busy, message, run } = useOperacao(R, entry, apply);
  const i = entry.data.identification;
  function form(action, label, button) {
    const budget = action === "budget";
    return h(
      "form",
      {
        onSubmit: async (e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.amount;
          if ((await run(action, Number(input.value))) && !budget)
            input.value = "";
        },
      },
      h(
        "label",
        null,
        label,
        h("input", {
          key: budget ? i?.totalPoints : "grant",
          type: "number",
          name: "amount",
          min: budget ? 0 : 1,
          max: 1000000,
          step: 1,
          required: true,
          disabled: busy,
          placeholder: budget ? "0" : "Ex.: 5",
          defaultValue: budget ? (i?.totalPoints ?? 100) : "",
        }),
      ),
      h(
        "button",
        {
          className: "button " + (budget ? "button-outline" : "button-primary"),
          disabled: busy,
        },
        button,
      ),
    );
  }
  return h(
    R.Fragment,
    null,
    h(
      "div",
      { className: "xp-forms" },
      form("budget", "Orçamento inicial", "Salvar orçamento"),
      form("grant", "XP a liberar", "Autorizar XP"),
    ),
    h(
      "div",
      { className: "xp-info" },
      h("span", null, "Resgatados: " + (i?.experiencePoints || 0) + " XP"),
      h("span", null, "Total: " + totalFicha(i) + " pts"),
      h("strong", null, "Pendentes: " + (entry.pending_xp || 0) + " XP"),
      entry.pending_xp > 0 &&
        h(
          "button",
          {
            className: "button button-outline",
            disabled: busy,
            onClick: () => run("cancel"),
          },
          "Cancelar pendentes",
        ),
    ),
    h(
      "p",
      { role: "status" },
      message ||
        "As autorizações se acumulam. O jogador precisa resgatar o XP na ficha.",
    ),
  );
}
export function Resgate({ react: R, entry, apply, owner }) {
  const h = R.createElement,
    { busy, message, run } = useOperacao(R, entry, apply);
  const i = entry.data.identification,
    pending = entry.pending_xp || 0;
  const line = (title, num) =>
    h("div", { className: "xp-info" }, title, h("strong", null, num));
  return h(
    "div",
    { className: "resgate-xp" },
    line("Orçamento inicial", i?.totalPoints ?? 100),
    line("XP resgatado", i?.experiencePoints ?? 0),
    line("Pontos autorizados", pending),
    owner &&
      h(
        "button",
        {
          className: "button button-primary",
          disabled: !pending || busy,
          onClick: () => run("claim"),
        },
        "Resgatar pontos",
      ),
    h(
      "p",
      { role: "status" },
      message ||
        (owner
          ? pending
            ? "Disponíveis para resgate: " + pending + " XP."
            : "Aguardando autorização do mestre."
          : "Gerencie estes valores no Painel do Mestre."),
    ),
  );
}
