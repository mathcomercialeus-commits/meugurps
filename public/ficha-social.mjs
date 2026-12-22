// GURPS Lite 3e, pp. 6–7 e 10. Status segue a campanha HEXAEDRO.
export const status = [
  [
    8,
    40,
    "👑 Soberano Imperial",
    "Imperador",
    "Autoridade máxima sobre todo o Império",
  ],
  [
    7,
    35,
    "👑 Casa Imperial",
    "Herdeiro Imperial / Príncipe Imperial",
    "Família direta do Imperador",
  ],
  [
    6,
    30,
    "👑 Monarquia Vassala",
    "Rei / Sultão / Xá",
    "Governa um dos 4 reinos",
  ],
  [
    5,
    25,
    "⚜️ Alta Aristocracia",
    "Grande Príncipe / Duque",
    "Grandes territórios e famílias",
  ],
  [4, 20, "⚜️ Alta Nobreza", "Marquês", "Grandes senhores"],
  [3, 15, "🏰 Nobreza Superior", "Conde", "Senhor territorial importante"],
  [2, 10, "🏰 Nobreza Menor", "Barão", "Pequenos domínios"],
  [1, 5, "⚔️ Pequena Nobreza", "Cavaleiro", "Nobre de baixa posição"],
  [
    0,
    1,
    "🔨 Cidadão Livre",
    "Artesão / Mercador comum",
    "Pessoa respeitável, mas sem nobreza",
  ],
  [-1, 0, "🌾 Povo", "Camponês / Trabalhador", "Baixo status social"],
  [-2, 0, "🧺 Dependente", "Servo", "Pouca autonomia"],
  [-3, 0, "⛓️ Sem Status", "Escravo / Cativo", "Fora da sociedade livre"],
];
const aparencias = [
  [
    "Hedionda",
    -20,
    "−4 na reação de quem o vê, salvo criaturas totalmente alienígenas.",
  ],
  [
    "Feia",
    -10,
    "−2 na reação de quem o vê, salvo criaturas totalmente alienígenas.",
  ],
  ["Sem atrativos", -5, "−1 na reação da própria raça."],
  ["Comum", 0, "Sem modificador de reação."],
  ["Atraente", 5, "+1 na reação da própria raça."],
  [
    "Bela",
    15,
    "+2 para o mesmo sexo e +4 para o sexo oposto em raças iguais ou semelhantes.",
  ],
  [
    "Muito bela",
    25,
    "+2 para o mesmo sexo e +6 para o sexo oposto em raças iguais ou semelhantes.",
  ],
];
const custosMagia = [0, 15, 25, 35];
const sinal = (n) => (n > 0 ? "+" + n : String(n));
const pts = (n) => n + (Math.abs(n) === 1 ? " pt" : " pts");
const nivel = (n, max) =>
  Math.max(0, Math.min(max, Math.trunc(Number(n) || 0)));
export function calcularFicha(c) {
  const r = c.reactionAdjustments || {};
  const nome = String(r.appearance || "Comum").trim();
  const aliases = {
    normal: "Comum",
    bonita: "Bela",
    bonito: "Bela",
    belo: "Bela",
    "muito bonita": "Muito bela",
    "muito bonito": "Muito bela",
    feio: "Feia",
    hediondo: "Hedionda",
    "pouco atraente": "Sem atrativos",
  };
  const aparencia = aparencias.find(
    ([a]) =>
      a.toLowerCase() === (aliases[nome.toLowerCase()] || nome).toLowerCase(),
  ) || [
    nome,
    0,
    "Descrição antiga. Escolha uma categoria para calcular o custo.",
  ];
  const posicao = status.find(([n]) => n === Number(r.status ?? 0)) || [
    r.status,
    0,
    "Fora da escala",
    "Escolha um nível de Status",
    "",
  ];
  const carisma = nivel(r.charisma, 9999);
  const voz = !!r.melodiousVoice;
  const mod =
    Math.sign(Number(r.reputationLevel) || 0) *
    nivel(Math.abs(r.reputationLevel), 4);
  const grupo = [1, 2, 3, 0].includes(r.reputationGroup)
    ? r.reputationGroup
    : 1;
  const freq = [1, 2, 3].includes(r.reputationFrequency)
    ? r.reputationFrequency
    : 1;
  const reputacao = grupo ? Math.trunc((mod * 5) / grupo / freq) : 0;
  const social =
    aparencia[1] + posicao[1] + carisma * 5 + (voz ? 10 : 0) + reputacao;
  const magery = nivel(c.identification?.magery, 3);
  return {
    r,
    aparencia,
    posicao,
    carisma,
    voz,
    mod,
    grupo,
    freq,
    reputacao,
    social,
    magery,
    magia: custosMagia[magery],
  };
}
export function campoMagia(h, f, disabled, update) {
  return h(
    "select",
    {
      value: f.magery,
      disabled,
      "aria-label": "Aptidão Mágica",
      onChange: (e) => update("identification.magery", Number(e.target.value)),
    },
    custosMagia.map((c, i) =>
      h(
        "option",
        { key: i, value: i },
        (i ? "Nível " + i : "Sem aptidão") + " · " + pts(c),
      ),
    ),
  );
}
export function camposSociais(h, f, disabled, update) {
  const {
    r,
    aparencia,
    posicao,
    carisma,
    voz,
    mod,
    grupo,
    freq,
    reputacao,
    social,
  } = f;
  const props = (key, label, parse = Number) => ({
    disabled,
    "aria-label": label,
    onChange: (e) =>
      update("reactionAdjustments." + key, parse(e.target.value)),
  });
  const select = (key, label, value, options, parse) =>
    h(
      "label",
      null,
      label,
      h(
        "select",
        { ...props(key, label, parse), value },
        options.map(([v, s]) => h("option", { key: v, value: v }, s)),
      ),
    );
  const hint = (s) => h("div", { className: "social-note" }, s);
  return h(
    "div",
    { className: "social-fields" },
    select(
      "appearance",
      "Aparência",
      aparencia[0],
      (aparencias.includes(aparencia)
        ? aparencias
        : [aparencia, ...aparencias]
      ).map(([a, c]) => [a, a + " · " + pts(c)]),
      String,
    ),
    hint(aparencia[2]),
    h(
      "label",
      null,
      "Carisma · " + pts(carisma * 5),
      h("input", {
        ...props("charisma", "Carisma", (v) =>
          v === "" ? "" : nivel(v, 9999),
        ),
        type: "number",
        min: 0,
        step: 1,
        value: r.charisma === "" ? "" : carisma,
      }),
    ),
    hint("+1 na reação por nível • 5 pts por nível"),
    select(
      "melodiousVoice",
      "Voz Melodiosa",
      Number(voz),
      [
        [0, "Não · 0 pts"],
        [1, "Sim · +2 na reação · 10 pts"],
      ],
      (v) => v === "1",
    ),
    select(
      "status",
      "Status",
      posicao[0],
      (status.includes(posicao) ? status : [posicao, ...status]).map(
        ([n, c, a]) => [n, sinal(n) + " " + a + " · " + pts(c)],
      ),
    ),
    h(
      "div",
      { className: "social-detail" },
      h("strong", null, posicao[3]),
      hint(posicao[4]),
    ),
    h(
      "label",
      null,
      "Reputação · " + pts(reputacao),
      h("input", {
        ...props("reputation", "Descrição da reputação", String),
        value: r.reputation || "",
        placeholder: "Ex. Protetor dos mercadores",
      }),
    ),
    select(
      "reputationLevel",
      "Modificador de reação",
      mod,
      [4, 3, 2, 1, 0, -1, -2, -3, -4].map((n) => [
        n,
        n ? sinal(n) + " · " + pts(n * 5) + " de base" : "Sem modificador",
      ]),
    ),
    select("reputationGroup", "Público afetado", grupo, [
      [1, "Todos · valor integral"],
      [2, "Grupo grande · ½"],
      [3, "Grupo pequeno · ⅓"],
      [0, "Grupo raríssimo · 0 pts"],
    ]),
    select("reputationFrequency", "Reconhecimento", freq, [
      [1, "Sempre · valor integral"],
      [2, "Às vezes (10 ou menos) · ½"],
      [3, "Ocasionalmente (7 ou menos) · ⅓"],
    ]),
    hint(
      "5 pts por ±1, ajustados pelo público e pelo reconhecimento. Descarte as frações.",
    ),
    h(
      "div",
      { className: "social-total" },
      "Total social",
      h("strong", null, pts(social)),
    ),
    hint(
      "Esses custos e a Aptidão Mágica já entram no saldo. Evite repeti-los em Vantagens ou Desvantagens.",
    ),
  );
}

// Compatibilidade com navegadores sem field-sizing: content.
export function ajustarConduta(el) {
  if (!el || CSS.supports("field-sizing", "content")) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}
