import { bonusCriacao } from "./desvantagens.mjs";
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
          locked_xp: p.locked_xp,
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
  async function run(action, amount, targets) {
    if (busy) return;
    setBusy(true);
    notify("");
    try {
      const result = await request("points", {
        id: entry.id,
        version: entry.xp_version || 0,
        targets,
        action,
        amount,
      });
      apply(result);
      notify(
        {
          claim: "Pontos adicionados ao saldo.",
          award: amount + " XP atribuídos por ficha (" + targets?.length + ").",
          budget: "Orçamento salvo.",
          grant: "Autorização registrada.",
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
function Atribuir({ react: R, rows, apply }) {
  const h = R.createElement;
  const [checked, check] = R.useState([]);
  const chosen = rows.filter((row) => checked.includes(row.id));
  const { busy, message, run } = useOperacao(R, rows[0], apply);
  const all = chosen.length === rows.length;
  return h(
    "form",
    {
      className: "xp-batch",
      onSubmit: async (e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.amount;
        const targets = chosen.map((row) => ({
          id: row.id,
          version: row.xp_version || 0,
        }));
        if (await run("award", Number(input.value), targets)) {
          input.value = "";
          check([]);
        }
      },
    },
    h("strong", null, "Atribuir XP sem liberar o resgate"),
    h(
      "label",
      null,
      h("input", {
        type: "checkbox",
        checked: all,
        disabled: busy,
        onChange: () => check(all ? [] : rows.map((row) => row.id)),
      }),
      "Selecionar todos (" + chosen.length + " de " + rows.length + ")",
    ),
    h(
      "div",
      { className: "xp-list" },
      rows.map((row) => {
        const i = row.data.identification || {};
        const on = checked.includes(row.id);
        return h(
          "label",
          { key: row.id },
          h("input", {
            type: "checkbox",
            checked: on,
            disabled: busy,
            onChange: () =>
              check(
                on
                  ? checked.filter((id) => id !== row.id)
                  : [...checked, row.id],
              ),
          }),
          (i.name || "Sem nome") +
            " · " +
            (i.player || "Jogador") +
            " · " +
            ((row.locked_xp || 0) + (row.pending_xp || 0)) +
            " XP não resgatados",
        );
      }),
    ),
    h(
      "div",
      { className: "xp-info" },
      h(
        "label",
        null,
        "XP por ficha",
        h("input", {
          type: "number",
          name: "amount",
          required: true,
          min: 1,
          max: 1000000,
          disabled: busy,
        }),
      ),
      h(
        "button",
        {
          className: "button button-primary",
          disabled: busy || !chosen.length,
        },
        "Atribuir XP (" + chosen.length + ")",
      ),
    ),
    h(
      "p",
      { role: "status" },
      message || "Cada ficha marcada recebe a quantidade informada.",
    ),
  );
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
            "Orçamento e autorização individual",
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
          h(Atribuir, {
            react: R,
            rows,
            apply,
            key: rows
              .map((row) => row.id)
              .sort()
              .join(","),
          }),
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
          max: budget ? 1000000 : entry.locked_xp,
          step: 1,
          required: true,
          disabled: busy || (!budget && !entry.locked_xp),
          placeholder: budget ? "0" : "Ex.: 5",
          defaultValue: budget ? (i?.totalPoints ?? 100) : "",
        }),
      ),
      h(
        "button",
        {
          className: "button " + (budget ? "button-outline" : "button-primary"),
          disabled: busy || (!budget && !entry.locked_xp),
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
      h(
        "span",
        null,
        "Total: " +
          (totalFicha(i) + bonusCriacao(entry.data.disadvantages)) +
          " pts",
      ),
      h(
        "strong",
        null,
        "XP não resgatado: " +
          ((entry.locked_xp || 0) + (entry.pending_xp || 0)),
      ),
      h("span", null, "Bloqueado: " + (entry.locked_xp || 0)),
      h("span", null, "Autorizado: " + (entry.pending_xp || 0)),
      entry.locked_xp > 0 &&
        h(
          "button",
          {
            className: "button button-outline",
            disabled: busy,
            onClick: () => run("grant", entry.locked_xp),
          },
          "Autorizar tudo",
        ),
      entry.pending_xp > 0 &&
        h(
          "button",
          {
            className: "button button-outline",
            disabled: busy,
            onClick: () => run("cancel"),
          },
          "Revogar autorização",
        ),
    ),
    h(
      "p",
      { role: "status" },
      message ||
        "Autorize parte do XP bloqueado ou todo o saldo. Revogar mantém o XP na ficha.",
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
    line("XP não resgatado", pending + (entry.locked_xp || 0)),
    line("Disponível para resgate", pending),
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
