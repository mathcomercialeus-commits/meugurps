export const limiteDesvantagens = 45;
// GURPS Lite 3e (junho de 2003), pp. 11 e 21.
// As fichas anteriores registravam apenas o custo total de cada linha.
export function custoDesvantagem(item) {
  const custo = Number(item.cost);
  if (!Number.isFinite(custo) || !custo) return 0;
  const niveis = Math.max(1, Math.trunc(Number(item.niveis) || 1));
  return -Math.abs(custo) * niveis;
}

export function bonusCriacao(itens) {
  if (!Array.isArray(itens)) return 0;
  return itens.reduce(
    (bonus, item) => (item.adquirida ? bonus : bonus - custoDesvantagem(item)),
    0,
  );
}

export function balancoFicha(base, outrosGastos, bonus, manobras = []) {
  const custoManobras = (manobras ?? []).reduce((total, item) => {
    const valor = Number(item?.cost);
    return Number.isFinite(valor) && valor > 0 ? total + valor : total;
  }, 0);
  const gastos = outrosGastos + custoManobras;
  const orcamento = base + bonus;
  return { gastos, orcamento, saldo: orcamento - gastos, custoManobras };
}

export function resumoDesvantagens(itens, social, atributos, vontade) {
  const custos = itens.filter((item) => !item.adquirida).map(custoDesvantagem);
  const total = custos.reduce((soma, valor) => soma + valor, 0);
  // Os custos sociais e de atributos já entram no saldo nas respectivas seções.
  const negativos = [
    ...custos,
    social.aparencia[1],
    social.reputacao,
    social.posicao[1],
    vontade,
    ...atributos.filter(([nivel]) => nivel < 8).map(([, custo]) => custo),
  ].filter((valor) => valor < 0);
  const usados = negativos.reduce((soma, valor) => soma - valor, 0);
  return { total, usados, alerta: usados > limiteDesvantagens && negativos.length > 1 };
}

export function camposDesvantagem(h, item, disabled, salvar) {
  const campo = (titulo, chave, valor, min) =>
    h(
      "label",
      { className: "sheet-param-group" },
      h("span", { className: "sheet-param-label" }, titulo),
      h("input", {
        "aria-label": titulo,
        type: "number",
        className: "sheet-param-input",
        style: { width: 70 },
        value: valor,
        min,
        step: 1,
        disabled,
        placeholder: chave === "cost" ? "0" : "1",
        onChange: (event) => {
          const raw = event.target.value;
          salvar(
            chave,
            raw === ""
              ? ""
              : chave === "cost"
                ? -Math.abs(Number(raw))
                : Math.max(1, Math.trunc(Number(raw))),
          );
        },
        onBlur: (event) => {
          if (event.target.value === "")
            salvar(chave, chave === "cost" ? 0 : 1);
        },
      }),
    );
  return h(
    "div",
    { className: "sheet-item-params" },
    campo(
      "Custo por nível",
      "cost",
      item.cost === "" ? "" : -Math.abs(Number(item.cost) || 0),
    ),
    campo("Níveis", "niveis", item.niveis ?? 1, 1),
  );
}
