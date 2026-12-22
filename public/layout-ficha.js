const abas = {
  Combate: ["atributos", "combate", "manobras"],
  Perfil: ["retrato", "origem", "social"],
  Perícias: ["pericias"],
  Magias: ["magias"],
  Equipamentos: ["armaria", "itens"],
  "Traços e XP": ["pontos", "vantagens", "desvantagens"],
  Notas: ["conduta", "notas"],
};

export function usarLayoutFicha(React, usuario, id) {
  const chave = "hexa.ficha.layout." + usuario;
  const secao = "hexa.ficha.aba." + usuario + "." + id;
  const [classica, definir] = React.useState(() => {
    try { return localStorage.getItem(chave) === "classica"; }
    catch { return false; }
  });
  const [aba, escolher] = React.useState(() => {
    try {
      const anterior = sessionStorage.getItem(secao);
      if (Object.hasOwn(abas, anterior)) return anterior;
    } catch {}
    return "Combate";
  });
  function alternar() {
    definir(!classica);
    try { localStorage.setItem(chave, classica ? "abas" : "classica"); } catch {}
  }
  function navegar(nome) {
    escolher(nome);
    try { sessionStorage.setItem(secao, nome); } catch {}
    const nav = document.querySelector(".ficha-nav");
    if (nav && nav.getBoundingClientRect().top <= 1) nav.parentElement.scrollIntoView();
  }
  return {classica, alternar, aba, navegar, abas};
}
