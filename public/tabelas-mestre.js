export const tabelasMestre = {
  panico: {
    aba: "Pânico",
    titulo: "Tabela de Verificação de Pânico",
    regras: [
      "Quando o personagem falhar na Verificação de Pânico, role 3 dados e some a margem de falha. Consulte o total abaixo.",
      "O GM escolhe a Peculiaridade, Fobia, Fantasia ou Desvantagem Mental de acordo com o evento que causou o pânico. Sempre que possível, relacione-a a uma característica já existente. As desvantagens adquiridas reduzem o valor do personagem em pontos."
    ],
    linhas: [
      ["4–5","Atordoado por 1 turno. Recuperação automática em seguida."],
      ["6–7","Atordoado por 1 turno. Depois, teste IQ a cada turno até se recuperar."],
      ["8–9","Atordoado por 1 turno. Depois, teste Vontade a cada turno até se recuperar, com todos os modificadores do teste original."],
      ["10","Atordoado por 1D turnos. Depois, teste Vontade a cada turno até se recuperar."],
      ["11","Atordoado por 2D turnos. Depois, teste Vontade a cada turno até se recuperar."],
      ["12","Acesso de vômito. Trate como atordoamento por 15 turnos. Depois, teste HT a cada turno até se recuperar. Dependendo das circunstâncias, pode ser extremamente humilhante."],
      ["13","Adquire uma nova Peculiaridade (pág. 41). Somente desta forma o personagem pode adquirir mais de 5 Peculiaridades."],
      ["14–15","O personagem perde 1D pontos de Fadiga e fica atordoado como no resultado 10."],
      ["16","Atordoado por 1D turnos, como no resultado 10. Adquire uma nova Peculiaridade como no 13."],
      ["17","Desmaia por 1D minutos. Depois, teste HT por minuto até se recuperar."],
      ["18","Desmaia como no 17, mas faz o teste de HT imediatamente. Em caso de falha, perde 1 ponto de vida ao desmaiar."],
      ["19","Desmaio grave por 2D minutos. Depois, teste HT por minuto até se recuperar. Perde 1 ponto de vida."],
      ["20","Desmaia à beira de um estado de choque por 4D minutos. Sofre também 1 ponto de Fadiga."],
      ["21","Pânico. A vítima corre em círculos gritando, chora ou faz algo igualmente sem sentido por 1D minutos. Depois, teste IQ por minuto até se recuperar."],
      ["22","Adquire uma Grande Fantasia (pág. 32)."],
      ["23","Adquire uma Fobia Suave (pág. 35) ou outra desvantagem mental de 10 pontos."],
      ["24","O GM define uma consequência física grave, como cabelos brancos em uma noite ou envelhecimento súbito. Adquire 15 pontos de desvantagens físicas. Para esse fim, cada ano de idade conta como 3 pontos."],
      ["25","Se já tinha uma Fobia Suave ligada ao incidente, ela se torna Grave. Caso contrário, adquire uma nova Fobia Suave ou uma Desvantagem Mental de 10 pontos."],
      ["26","Desmaia por 1D minutos como no resultado 18 e adquire uma nova Fantasia de 10 pontos como no 22."],
      ["27","Desmaia por 1D minutos como no resultado 18 e adquire uma nova Desvantagem Mental de 10 pontos como no 23."],
      ["28","Coma leve. Fica inconsciente e testa IQ a cada 30 minutos para se recuperar. Todos os testes de habilidade e atributos sofrem −2 por 6 horas após recuperar os sentidos."],
      ["29","Coma. Como no 28, mas fica inconsciente por 1D horas. Depois, faz um teste de HT. A cada falha, permanece em coma por mais 1D horas e repete o teste."],
      ["30","Catatonia. Olha para o vazio por 1D dias. Depois, testa IQ. A cada falha, permanece catatônico por mais 1D dias e repete o teste. Sem cuidados médicos, perde 1 ponto de vida no primeiro dia, 2 no segundo e assim por diante. Se sobreviver e acordar, sofre −2 nos testes de habilidade e atributos por tantos dias quanto durou a catatonia."],
      ["31","Crise. Perde o controle do corpo, cai no chão e sofre uma convulsão de 1D minutos. Perde 2D pontos de Fadiga. Teste HT. Em caso de falha, sofre também 1D pontos de dano. Em falha crítica, perde 1 ponto de HT permanentemente."],
      ["32","Uma pontada de dor. Cai e sofre 2D pontos de dano por colapso cardíaco ou derrame."],
      ["33","Pânico total. Perde o controle e não pode fazer nada. O GM rola 3 dados. Quanto maior o resultado, mais inútil é a reação, como pular de um penhasco para fugir do monstro. Se sobreviver à primeira reação, teste IQ para superar o pânico. A cada falha, o GM rola novamente para determinar outra reação de pânico."],
      ["34","Adquire uma Fantasia Grave (pág. 32)."],
      ["35","Adquire uma Fobia Grave (pág. 35) ou outra Desvantagem Mental de 15 pontos."],
      ["36","Consequências físicas graves como no resultado 24, equivalentes a 20 pontos de Desvantagens Físicas."],
      ["37","Consequências físicas graves como no resultado 24, equivalentes a 30 pontos de Desvantagens Físicas."],
      ["38","Coma como no resultado 29 e uma Fantasia Grave como no 34."],
      ["39","Coma como no resultado 29 e uma Fobia Grave ou outra Desvantagem Mental de 30 pontos, como no 35."],
      ["40+","Como no resultado 39, mas também perde 1 ponto de IQ permanentemente. Isso reduz em 1 o nível de todas as perícias baseadas em IQ, incluindo perícias mágicas e psíquicas."]
    ]
  },
  magia: {
    aba: "Falhas mágicas",
    titulo: "Tabela de Falhas Críticas em Operações Mágicas",
    regras: ["Role 3 dados. O GM pode improvisar um resultado coerente com a mágica e a situação. Se o resultado for inadequado ou coincidir com o efeito pretendido pelo operador, role novamente."],
    linhas: [
      ["03","A mágica falha completamente. O operador sofre 1D pontos de dano."],
      ["04","O feitiço vira contra o feiticeiro."],
      ["05","A mágica afeta um dos companheiros do operador, escolhido ao acaso."],
      ["06","A mágica atinge um inimigo próximo, escolhido ao acaso."],
      ["07","A mágica produz apenas um som pungente e cheiro de enxofre."],
      ["08","A mágica atinge alguém ou algo diferente do alvo original, seja amigo, inimigo ou objeto. O GM escolhe ao acaso ou faz uma escolha interessante."],
      ["09","A mágica falha completamente e o operador sofre 1 ponto de dano."],
      ["10","A mágica falha completamente e o operador fica atordoado."],
      ["11","A mágica produz apenas um som intenso e um lampejo de luz colorida."],
      ["12","A mágica produz uma pálida amostra do efeito desejado."],
      ["13","A mágica produz um efeito inverso ao desejado."],
      ["14","A mágica produz um efeito inverso ao desejado sobre o alvo errado, escolhido ao acaso."],
      ["15","O operador esquece temporariamente a mágica. Teste IQ a cada semana até se lembrar. Durante esse período, estudar a mágica será perda de tempo. Nada mais acontece."],
      ["16","A mágica parece funcionar, mas tudo não passa de uma ilusão inútil."],
      ["17","A mágica falha completamente e o braço direito do operador fica incapacitado. A recuperação leva 1 semana."],
      ["18","A mágica falha completamente. Um demônio (pág. 103 e MB pág. 154) aparece e ataca o operador, a menos que, na opinião do GM, a mágica e o operador tenham a melhor e a mais pura das intenções. Nesse caso, role novamente."]
    ]
  }
};
