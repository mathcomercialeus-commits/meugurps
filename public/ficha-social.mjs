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
    "Hediondo",
    -20,
    "−4 na reação de quem o vê, salvo criaturas totalmente alienígenas.",
    [-4],
  ],
  [
    "Muito feio",
    -10,
    "−2 na reação de quem o vê, salvo criaturas totalmente alienígenas.",
    [-2],
  ],
  ["Feio", -5, "−1 na reação da própria raça.", [-1]],
  ["Comum", 0, "Sem modificador de reação.", [0]],
  ["Atraente", 5, "+1 na reação da própria raça.", [1]],
  [
    "Bonito",
    15,
    "+2 para o mesmo sexo e +4 para o sexo oposto em raças iguais ou semelhantes.",
    [2, 4],
  ],
  [
    "Muito bonito",
    25,
    "+2 para o mesmo sexo e +6 para o sexo oposto em raças iguais ou semelhantes.",
    [2, 6],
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
  const aliases = new Map([
    ["normal", "Comum"],
    ["comun", "Comum"],
    ["hedionda", "Hediondo"],
    ["feia", "Muito feio"],
    ["sem atrativos", "Feio"],
    ["pouco atraente", "Feio"],
    ["bonita", "Bonito"],
    ["bela", "Bonito"],
    ["belo", "Bonito"],
    ["muito bonita", "Muito bonito"],
    ["muito bela", "Muito bonito"],
  ]);
  const aparencia = aparencias.find(
    ([a]) =>
      a.toLowerCase() ===
      (aliases.get(nome.toLowerCase()) || nome).toLowerCase(),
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
  // Preserve o custo histórico até a escolha de um nível na escala simplificada.
  const anterior = grupo ? Math.trunc((mod * 5) / grupo / freq) : 0;
  const legado = Math.trunc(Number(r.reputationPoints ?? anterior) || 0);
  const reputacao = Number.isInteger(r.reputationRank)
    ? Math.max(-4, Math.min(4, r.reputationRank)) * 5
    : legado;
  // O alcance e a frequência das fichas antigas afetam o custo, não o nível.
  const antigo =
    !Number.isInteger(r.reputationRank) &&
    (r.reputationPoints != null || r.reputationLevel != null);
  const nivelRep = !antigo
    ? reputacao / 5
    : r.reputationLevel != null
      ? mod
      : reputacao % 5 === 0 && Math.abs(reputacao) <= 20
        ? reputacao / 5
        : null;
  const base =
    (status.includes(posicao) ? posicao[0] : 0) +
    carisma +
    (voz ? 2 : 0) +
    (nivelRep ?? 0);
  const reacao = (aparencia[3] || [0]).map((valor) => base + valor);
  const social =
    aparencia[1] + posicao[1] + carisma * 5 + (voz ? 10 : 0) + reputacao;
  const magery = nivel(c.identification?.magery, 3);
  return {
    r,
    aparencia,
    posicao,
    carisma,
    voz,
    reputacao,
    nivelRep,
    antigo,
    reacao,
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
  const { r, aparencia, posicao, carisma, voz, reputacao, social } = f;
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
    select(
      "reputationRank",
      "Reputação",
      f.antigo && f.nivelRep * 5 !== reputacao ? "antiga" : f.nivelRep,
      [
        ...(f.antigo && f.nivelRep * 5 !== reputacao
          ? [
              [
                "antiga",
                (f.nivelRep == null ? "Nível indefinido" : sinal(f.nivelRep)) +
                  " · " +
                  pts(reputacao) +
                  " (anterior)",
              ],
            ]
          : []),
        ...Array.from({ length: 9 }, (_, index) => {
          const rank = index - 4;
          const label = rank === 0 ? "Neutra" : (rank > 0 ? "+" : "") + rank;
          return [rank, label + " · " + pts(rank * 5)];
        }),
      ],
    ),
    h(
      "div",
      { className: "social-total" },
      "Total social",
      h("strong", null, f.reacao.map(sinal).join(" ou ")),
    ),
    f.reacao.length === 2 &&
      hint("Primeiro valor para o mesmo sexo e segundo para o sexo oposto."),
    f.nivelRep == null &&
      hint(
        "O custo antigo foi mantido. Escolha um nível para incluir a reputação na reação.",
      ),
    h(
      "div",
      { className: "social-total social-cost" },
      "Custo na ficha",
      h("strong", null, pts(social)),
    ),
    hint(
      "O total social soma os modificadores de reação aplicáveis. O custo já entra no saldo da ficha.",
    ),
  );
}

// Compatibilidade com navegadores sem field-sizing: content.
export function ajustarConduta(el) {
  if (!el || CSS.supports("field-sizing", "content")) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}
