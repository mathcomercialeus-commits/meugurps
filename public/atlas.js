import { request } from "./api.js";
const normal = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const sortName = (a, b) =>
  a.name.localeCompare(b.name, "pt-BR", { numeric: true });
export function Atlas({
  react,
  characters,
  campaigns,
  filters,
  setFilters,
  open,
  remove,
  create,
  changed,
}) {
  const { createElement: h, useState, useEffect, useRef } = react;
  const [places, setPlaces] = useState(null),
    [modal, setModal] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const change = (patch) => setFilters((old) => ({ ...old, ...patch }));
  const {
    location = "all",
    type = "all",
    campaign = "all",
    query = "",
  } = filters;
  const load = () => {
    setError("");
    request("atlas")
      .then(setPlaces)
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (modal) dialog.current.showModal();
  }, [modal]);
  const btn = (title, onClick, cls = "button button-outline", props = {}) =>
    h("button", { type: "button", className: cls, onClick, ...props }, title);
  if (!places)
    return h(
      "div",
      { className: "panel" },
      error || "Carregando territórios…",
      error && btn("Tentar novamente", load),
    );
  const regions = places.filter((p) => !p.parent_id).sort(sortName);
  const cities = (id) =>
    places.filter((p) => p.parent_id === id).sort(sortName);
  const byId = new Map(places.map((p) => [p.id, p]));
  const current = byId.get(location),
    region = current?.parent_id ? byId.get(current.parent_id) : current;
  const path = (id) => {
    const p = byId.get(id);
    return p
      ? (p.parent_id ? byId.get(p.parent_id)?.name + " › " : "") + p.name
      : "Sem localização";
  };
  const selected = current?.id || (location === "none" ? "none" : "all");
  const campaignName = (id) =>
    campaigns.find((c) => c.id === id)?.name || "Sem campanha";
  const all = characters.filter((c) => c.is_npc);
  const roster = all.filter(
    (c) => campaign === "all" || (c.campaign_id || "none") === campaign,
  );
  const within = (c, id) =>
    id === "all" ||
    (id === "none"
      ? !c.place_id
      : c.place_id === id || byId.get(c.place_id)?.parent_id === id);
  const here = roster.filter((c) => within(c, selected));
  const list = here
    .map((c) => ({
      c,
      name: c.data.identification?.name || "Sem nome",
      job: c.data.identification?.archetype || "",
      avatar: c.data.identification?.avatar,
    }))
    .filter(
      ({ c, name, job }) =>
        (type === "all" || (type === "monster") === c.monster) &&
        normal(
          [name, job, path(c.place_id), campaignName(c.campaign_id)].join(" "),
        ).includes(normal(query.trim())),
    )
    .sort(sortName);
  const show = (mode, detail = {}) => {
    setError("");
    setModal({ mode, ...detail });
  };
  const close = () => {
    if (!busy) {
      setModal(null);
      setError("");
    }
  };
  const selectPlace = (id) => change({ location: id, query: "" });
  const row = (id, label, cls = "") =>
    btn(
      [
        h("span", { key: "name" }, label),
        h("b", { key: "count" }, roster.filter((c) => within(c, id)).length),
      ],
      () => selectPlace(id),
      "atlas-place " + cls,
      { key: id, "aria-pressed": id === selected },
    );
  const opt = (id, name) => h("option", { key: id, value: id }, name);
  const placeOptions = [
    opt("", "Sem localização"),
    ...regions.flatMap((p) => [
      opt(p.id, p.name + " · Região"),
      ...cities(p.id).map((city) => opt(city.id, p.name + " › " + city.name)),
    ]),
  ];
  const campaignOptions = [
    opt("none", "Sem campanha"),
    ...campaigns.map((c) => opt(c.id, c.name)),
  ];
  const edit = modal?.entry;
  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const mode = modal.mode,
      name = values.name?.trim();
    if ("name" in values && !name) return setError("Digite um nome.");
    setBusy(true);
    setError("");
    try {
      if (mode === "new" || mode === "move") {
        const place = values.place || null,
          monster = values.kind === "monster";
        if (edit) {
          const patch = await request("atlas", {
            op: "move",
            id: edit.id,
            place,
            monster,
          });
          changed(patch);
        } else {
          await create({
            name,
            monster,
            place,
            campaign: values.campaign === "none" ? null : values.campaign,
          });
        }
        change({
          location: place || "none",
          type: "all",
          query: "",
          campaign: edit || campaign === "all" ? campaign : values.campaign,
        });
      } else {
        const p = await request("atlas", {
          op: mode === "rename" || mode === "delete" ? mode : "create",
          id: current?.id,
          parent: values.parent || null,
          name,
        });
        setPlaces((old) =>
          mode === "delete"
            ? old.filter((a) => a.id !== p.id)
            : [...old.filter((a) => a.id !== p.id), p],
        );
        selectPlace(mode === "delete" ? current.parent_id || "all" : p.id);
      }
      setModal(null);
    } catch (e) {
      setError(e.message || "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  };
  const field = (label, el) => h("label", null, label, el);
  const mode = modal?.mode;
  const heading = {
    new: "Nova ficha",
    move: "Organizar ficha",
    city: "Nova cidade",
    region: "Nova região",
    rename: "Renomear local",
    delete: "Excluir local",
  }[mode];
  const form =
    modal &&
    h(
      "dialog",
      {
        ref: dialog,
        className: "atlas-dialog",
        onCancel: (e) => {
          e.preventDefault();
          close();
        },
      },
      h(
        "form",
        { onSubmit: save },
        h("p", { className: "eyebrow" }, "Atlas do mestre"),
        h("h2", null, heading),
        mode === "delete"
          ? h(
              "p",
              null,
              "Excluir “" +
                current.name +
                "”? Apenas locais vazios podem ser excluídos.",
            )
          : edit
            ? h("strong", null, edit.data.identification?.name)
            : field(
                "Nome",
                h("input", {
                  name: "name",
                  required: true,
                  maxLength: 90,
                  defaultValue: mode === "rename" ? current.name : "",
                  placeholder:
                    mode === "region"
                      ? "Ex.: Costa de Âmbar"
                      : mode === "city"
                        ? "Ex.: Porto das Brumas"
                        : "Nome da ficha",
                }),
              ),
        mode === "city" &&
          field(
            "Região",
            h(
              "select",
              { name: "parent", defaultValue: region?.id, required: true },
              regions.map((r) => opt(r.id, r.name)),
            ),
          ),
        (mode === "new" || edit) &&
          h(
            react.Fragment,
            null,
            field(
              "Tipo de ficha",
              h(
                "select",
                {
                  name: "kind",
                  defaultValue: edit
                    ? edit.monster
                      ? "monster"
                      : "npc"
                    : modal.kind,
                },
                opt("npc", "NPC"),
                opt("monster", "Monstro"),
              ),
            ),
            field(
              "Localização",
              h(
                "select",
                {
                  name: "place",
                  defaultValue: edit ? edit.place_id || "" : current?.id || "",
                },
                placeOptions,
              ),
            ),
            !edit &&
              field(
                "Campanha",
                h(
                  "select",
                  {
                    name: "campaign",
                    defaultValue: campaign === "all" ? "none" : campaign,
                  },
                  campaignOptions,
                ),
              ),
          ),
        error && h("p", { role: "alert" }, error),
        h(
          "footer",
          null,
          btn("Cancelar", close),
          h(
            "button",
            {
              type: "submit",
              disabled: busy,
              className: "button button-primary",
            },
            busy
              ? "Salvando…"
              : mode === "delete"
                ? "Excluir"
                : mode === "new"
                  ? "Criar ficha"
                  : "Salvar",
          ),
        ),
      ),
    );
  return h(
    "section",
    { className: "atlas screen is-visible" },
    h(
      "header",
      null,
      h(
        "div",
        null,
        h("p", { className: "eyebrow" }, "Atlas do mestre"),
        h("h1", null, "NPCs e monstros"),
      ),
      h(
        "div",
        { className: "atlas-actions" },
        btn(
          "+ NPC",
          () => show("new", { kind: "npc" }),
          "button button-primary",
        ),
        btn(
          "+ Monstro",
          () => show("new", { kind: "monster" }),
          "button button-outline beast",
        ),
      ),
    ),
    h(
      "div",
      { className: "atlas-layout" },
      h(
        "aside",
        { className: "panel" },
        h("h2", null, "Territórios"),
        field(
          "Campanha",
          h(
            "select",
            {
              value: campaign,
              onChange: (e) => change({ campaign: e.target.value }),
            },
            opt("all", "Todas as campanhas"),
            campaignOptions,
          ),
        ),
        h(
          "div",
          { className: "atlas-actions" },
          btn("+ Região", () => show("region")),
          btn("+ Cidade", () => show("city"), "button button-outline", {
            disabled: !regions.length,
          }),
        ),
        !regions.length &&
          h("p", null, "Crie uma região para adicionar cidades."),
        h(
          "nav",
          { "aria-label": "Territórios" },
          row("all", "Todos os locais"),
          row("none", "Sem localização"),
          regions.map((r) =>
            h(
              "div",
              { key: r.id, className: "atlas-branch" },
              row(r.id, "◇ " + r.name),
              cities(r.id).map((city) => row(city.id, city.name, "city")),
            ),
          ),
        ),
      ),
      h(
        "div",
        { className: "atlas-list" },
        h(
          "div",
          { className: "atlas-heading" },
          h(
            "h2",
            null,
            selected === "all" ? "Todos os locais" : path(selected),
          ),
          current &&
            h(
              "div",
              { className: "atlas-actions" },
              btn("Renomear", () => show("rename"), "atlas-link"),
              btn("Excluir local", () => show("delete"), "atlas-link"),
            ),
        ),
        h("input", {
          type: "search",
          "aria-label": "Buscar fichas",
          value: query,
          onChange: (e) => change({ query: e.target.value }),
          placeholder: "Buscar por nome, arquétipo, cidade ou região…",
        }),
        h(
          "div",
          { className: "atlas-actions" },
          [
            ["all", "Todos"],
            ["npc", "NPCs"],
            ["monster", "Monstros"],
          ].map(([id, title]) =>
            btn(
              title +
                " · " +
                here.filter(
                  (c) => id === "all" || (id === "monster") === c.monster,
                ).length,
              () => change({ type: id }),
              "atlas-tab",
              { key: id, "aria-pressed": type === id },
            ),
          ),
        ),
        list.length
          ? h(
              "div",
              { className: "atlas-grid" },
              list.map(({ c, name, job, avatar }) =>
                h(
                  "article",
                  {
                    key: c.id,
                    className:
                      "panel atlas-card" + (c.monster ? " creature" : ""),
                  },
                  h(
                    "div",
                    { className: "atlas-id" },
                    avatar
                      ? h("img", { src: avatar, alt: "" })
                      : h("i", null, c.monster ? "♞" : "♟"),
                    h(
                      "div",
                      null,
                      h("small", null, c.monster ? "Monstro" : "NPC"),
                      h("h3", null, name),
                      job !== "NPC" && job !== "Monstro" && h("p", null, job),
                    ),
                  ),
                  h(
                    "div",
                    { className: "atlas-address" },
                    "⌖ ",
                    path(c.place_id),
                  ),
                  h("p", null, campaignName(c.campaign_id)),
                  h(
                    "footer",
                    null,
                    btn("Abrir ficha", () => open(c), "button button-outline"),
                    btn(
                      "Organizar",
                      () => show("move", { entry: c }),
                      "atlas-link",
                    ),
                    btn("Excluir", () => remove(c.id), "npc-remove"),
                  ),
                ),
              ),
            )
          : h(
              "div",
              { className: "panel atlas-empty" },
              h("h3", null, "Nenhuma ficha aqui"),
              h(
                "p",
                null,
                query || type !== "all"
                  ? "Experimente outra busca ou filtro."
                  : "Crie um NPC ou monstro neste local. Para mover uma ficha existente, escolha Todos os locais e clique em Organizar.",
              ),
              btn("Mostrar todas", () => setFilters({})),
            ),
      ),
    ),
    form,
  );
}
