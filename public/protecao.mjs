export function defesaPassiva(itens = []) {
  let armadura = 0,
    escudo = 0;
  for (const item of itens) {
    if (!item.inUse) continue;
    const dp = Math.trunc(Number(item.dp) || 0);
    if (item.type === "armor") armadura = Math.max(armadura, dp);
    if (item.type === "shield") escudo = Math.max(escudo, dp);
  }
  return { armadura, escudo, total: armadura + escudo };
}

export function defesas(ficha, movimento) {
  const dp = defesaPassiva(ficha.armory);
  const combate = ficha.combat || {};
  const bonus = Number(combate.defenseBonus) || 0;
  return {
    ...dp,
    esquiva: movimento.esquiva + dp.total,
    bloqueio: (Number(combate.block) || 0) + bonus + dp.total,
    aparar: (Number(combate.parryWeapon) || 0) + bonus + dp.total,
  };
}

export function campoDP(h, item, bloqueado, alterar) {
  if (!["armor", "shield"].includes(item.type)) return null;
  return h(
    "label",
    {
      className: "sheet-param-group",
      style: { margin: 0 },
      title: "Defesa Passiva",
    },
    h("span", { className: "sheet-param-label" }, "DP"),
    h("input", {
      type: "number",
      min: 0,
      step: 1,
      "aria-label": "Defesa Passiva (DP)",
      className: "sheet-param-input",
      style: { width: 58 },
      disabled: bloqueado,
      value: item.dp ?? 0,
      onChange: (e) =>
        alterar(
          e.target.value === ""
            ? ""
            : Math.max(0, Math.trunc(Number(e.target.value))),
        ),
      onBlur: (e) => {
        if (e.target.value === "") alterar(0);
      },
    }),
  );
}

export function painelDP(h, dp, rolar) {
  return h(
    "div",
    { className: "metric dp-resumo" },
    h(
      "div",
      null,
      h("span", null, "Defesa Passiva (DP)"),
      h("b", null, dp.total),
      h("small", null, "Armadura " + dp.armadura + " + Escudo " + dp.escudo),
    ),
    h(
      "button",
      {
        type: "button",
        className: "action-btn-roll combat-roll-btn",
        disabled: !dp.total,
        title: "Rolar somente a Defesa Passiva",
        onClick: () => rolar("Defesa Passiva", dp.total),
      },
      "3d6 só DP",
    ),
  );
}
