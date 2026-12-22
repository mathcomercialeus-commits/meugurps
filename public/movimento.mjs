// GURPS Lite 3e, pp. 21, 26, 28–29. Escala métrica da ficha (2 lb ≈ 1 kg).
export const fatoresCarga = [1, 2, 3, 6, 10];
export function movimento(ficha = {}, calcularNH) {
  const { combat: c = {}, attributes: a = {} } = ficha;
  const atributos = Object.fromEntries(
    ["st", "dx", "iq", "ht", "will"].map((k) => [k, Number(a[k]?.val ?? 10)]),
  );
  const { st, dx, ht } = atributos;
  const peso =
    Math.round(
      [...(ficha.equipment || []), ...(ficha.armory || [])].reduce(
        (total, item) =>
          total +
          (Number(item.weight) || 0) * Math.max(0, Number(item.quantity ?? 1)),
        0,
      ) * 1e6,
    ) / 1e6;
  const indice = fatoresCarga.findIndex((f) => peso <= st * f);
  const penalty = indice < 0 ? 4 : indice;
  const carga = {
    penalty,
    name: ["Nenhuma", "Leve", "Média", "Pesada", "Muito pesada"][penalty],
  };
  const basica = (dx + ht) / 4;
  const velocidade = Math.max(0, basica + Number(c.speedMod || 0));
  const adicional = Math.trunc(Number(c.moveMod) || 0);
  const corrida =
    Math.max(
      0,
      ...(ficha.skills || [])
        .filter(eCorrida)
        .map((s) => nhCorrida(s, ht, calcularNH)),
    ) / 8;
  const ferido = Number(c.hp ?? ht) <= 3;
  const fadiga = Number(c.fatiguePhysical ?? st);
  const imovel = fadiga <= 0 || peso > 15 * st;
  const valor = velocidade + adicional - penalty;
  const baseMov = Math.floor(valor + corrida);
  const deslocamento = imovel
    ? 0
    : Math.max(
        1,
        Math.floor(baseMov / (ferido ? 2 : 1) / (fadiga <= 3 ? 2 : 1)),
      );
  const esquiva = imovel
    ? 0
    : Math.max(
        0,
        Math.floor(
          (Math.max(1, Math.floor(valor)) + Number(c.defenseBonus || 0)) /
            (ferido ? 2 : 1),
        ),
      );
  const avisos = [];
  if (ferido) avisos.push("Até 3 PV, Deslocamento e Esquiva caem à metade.");
  if (fadiga <= 0)
    avisos.push("Sem fadiga física restante, o personagem fica inconsciente.");
  else if (fadiga <= 3)
    avisos.push(
      "Até 3 pontos de fadiga restantes, o Deslocamento cai à metade.",
    );
  if (peso > 15 * st) avisos.push("Peso acima do limite de levantamento.");
  else if (indice < 0)
    avisos.push(
      "Acima da carga muito pesada, só é possível avançar poucos passos.",
    );
  return {
    ht,
    st,
    peso,
    carga,
    basica,
    velocidade,
    adicional,
    corrida,
    deslocamento,
    esquiva,
    avisos,
  };
}
export function controlesCombate(h, combat = {}, m, bloqueado, editar) {
  function campo(label, key, padrao, classe, step = 1) {
    const minimo =
      key.endsWith("Temporary") || key === "fatiguePhysical" ? 0 : undefined;
    return h(
      "label",
      { className: "metric " + classe },
      h("span", null, label),
      h("input", {
        type: "number",
        "aria-label": label,
        min: minimo,
        disabled: bloqueado,
        step,
        value: combat[key] ?? padrao,
        onChange: (e) =>
          editar(
            "combat." + key,
            e.target.value === ""
              ? ""
              : step === 1
                ? Math.max(minimo ?? -Infinity, Math.trunc(+e.target.value))
                : +e.target.value,
          ),
        onBlur: (e) => {
          if (e.target.value === "") editar("combat." + key, padrao);
        },
      }),
    );
  }
  return {
    recursos: h(
      "div",
      { className: "recursos-combate" },
      h(
        "div",
        null,
        campo("PV (Vida)", "hp", m.ht, "vitality"),
        campo("PV temporários", "hpTemporary", 0, "vitality"),
      ),
      h(
        "div",
        null,
        campo("Fadiga física", "fatiguePhysical", m.st, "fatigue"),
        campo("Fadiga temporária", "fatigueTemporary", 0, "fatigue"),
      ),
    ),
    ajustes: h(
      "div",
      { className: "ajustes-movimento" },
      h(
        "div",
        null,
        campo("Deslocamento adicional", "moveMod", 0, ""),
        campo("Velocidade adicional", "speedMod", 0, "", 0.25),
      ),
      h(
        "p",
        null,
        "Velocidade básica (DX + HT) ÷ 4 = " +
          m.basica.toFixed(2).replace(".", ",") +
          " · Carga " +
          -m.carga.penalty +
          " · Corrida +" +
          String(m.corrida).replace(".", ",") +
          " (só no deslocamento terrestre).",
      ),
      ...m.avisos.map((msg) => h("p", { key: msg }, msg)),
    ),
  };
}

export function eCorrida(s) {
  return /^(corrida|running)(?:\s*\(.*\))?$/i.test(String(s.name ?? "").trim());
}
export function nhCorrida(s, ht, calcularNH) {
  if (s.cost == null && s.nh != null) return Number(s.nh) || 0;
  return calcularNH(
    ht,
    "physical",
    "hard",
    Number(s.cost) || 0,
    Number(s.bonus) || 0,
  );
}
