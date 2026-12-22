export function ColarImagem({ react: R, usar }) {
  const h = R.createElement,
    [preview, setPreview] = R.useState(""),
    [msg, setMsg] = R.useState("");
  R.useEffect(() => {
    let seq = 0;
    async function paste(event) {
      const file = Array.from(event.clipboardData?.files || []).find((f) =>
        f.type.startsWith("image/"),
      );
      if (!file) return;
      event.preventDefault();
      const id = ++seq;
      setPreview("");
      setMsg("Preparando imagem…");
      try {
        const image = await createImageBitmap(file);
        if (seq !== id) {
          image.close();
          return;
        }
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas
          .getContext("2d")
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        let url = canvas.toDataURL("image/webp", 0.91);
        if (url.length > 2100000) url = canvas.toDataURL("image/jpeg", 0.78);
        if (url.length > 2400000) throw Error();
        setPreview(url);
        setMsg("");
      } catch {
        if (id === seq)
          setMsg(
            "Não foi possível ler a imagem. Tente copiar outra em PNG ou JPG.",
          );
      }
    }
    document.addEventListener("paste", paste);
    return () => {
      seq++;
      document.removeEventListener("paste", paste);
    };
  }, []);
  return h(
    "section",
    { className: "colar-imagem" },
    h("strong", null, "Colar imagem"),
    h("p", null, "Copie uma imagem e pressione Ctrl+V ou ⌘+V nesta janela."),
    msg && h("p", { role: "status" }, msg),
    preview &&
      h(
        R.Fragment,
        null,
        h("img", { src: preview, alt: "Prévia da imagem colada" }),
        h(
          "button",
          {
            type: "button",
            className: "button button-primary",
            onClick: () => usar(preview),
          },
          "Usar imagem colada",
        ),
      ),
  );
}
