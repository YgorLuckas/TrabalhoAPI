import express from "express";
import cors from "cors";
import fs from "fs";

// Caminho do arquivo JSON onde os jogadores serão salvos
const ARQUIVO = "./jogadores.json";

// Se o arquivo não existir, cria com array vazio
if (!fs.existsSync(ARQUIVO)) {
  fs.writeFileSync(ARQUIVO, "[]");
}

// Carrega os jogadores do arquivo
function carregarJogadores() {
  return JSON.parse(fs.readFileSync(ARQUIVO));
}

// Salva os jogadores no arquivo
function salvarJogadores(jogadores) {
  fs.writeFileSync(ARQUIVO, JSON.stringify(jogadores, null, 2));
}

const app = express();
app.use(cors());
app.use(express.json());

/* -------------------- FUNÇÕES DE BUSCA PARA WIKIDATA -------------------- */

async function buscarQID(nome) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    nome
  )}&language=pt&format=json`;
  const resp = await fetch(url);
  const j = await resp.json();
  if (!j.search || j.search.length === 0) return null;
  return j.search[0].id;
}

async function buscarDadosWikidata(qid) {
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&languages=pt|en&props=labels|aliases|claims&format=json`;
  const resp = await fetch(url);
  const j = await resp.json();
  return j.entities[qid];
}

/* -------------------- ROTA PARA BUSCAR CELEBRIDADE -------------------- */

app.get("/buscar", async (req, res) => {
  const nome = req.query.nome;
  if (!nome) return res.status(400).json({ erro: "Envie ?nome=" });

  try {
    const qid = await buscarQID(nome);
    if (!qid)
      return res.status(404).json({ erro: "Celebridade não encontrada" });

    const entidade = await buscarDadosWikidata(qid);

    const nomeArtistico =
      entidade.labels?.pt?.value || entidade.labels?.en?.value || nome;

    let nomeCompleto = null;
    if (entidade.claims?.P1477?.[0]?.mainsnak?.datavalue?.value?.text) {
      nomeCompleto = entidade.claims.P1477[0].mainsnak.datavalue.value.text;
    } else {
      const aliases = entidade.aliases?.pt;
      if (aliases && aliases.length > 0) {
        nomeCompleto = aliases[0].value;
      } else {
        nomeCompleto = nomeArtistico;
      }
    }

    const sexoQid = entidade.claims?.P21?.[0]?.mainsnak?.datavalue?.value?.id;
    let sexo = null;
    if (sexoQid) {
      const respSexo = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${sexoQid}&props=labels&languages=pt|en&format=json`
      );
      const js = await respSexo.json();
      const entSexo = js.entities[sexoQid];
      sexo = entSexo.labels?.pt?.value || entSexo.labels?.en?.value;
      sexo = sexo.charAt(0).toUpperCase() + sexo.slice(1).toLowerCase();
    }

    const nascimentoVal =
      entidade.claims?.P569?.[0]?.mainsnak?.datavalue?.value?.time;
    let dataNascimento = null;
    if (nascimentoVal) {
      const m = nascimentoVal.match(/(\d{4}-\d{2}-\d{2})/);
      dataNascimento = m ? m[1] : nascimentoVal;
    }

    const ocupacoes = entidade.claims?.P106
      ? entidade.claims.P106.map((o) => o.mainsnak.datavalue.value.id)
      : [];
    let categorias = [];
    if (ocupacoes.length > 0) {
      const respCat = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ocupacoes.join(
          "|"
        )}&props=labels&languages=pt|en&format=json`
      );
      const js = await respCat.json();
      categorias = ocupacoes.map((q) => {
        const ent = js.entities[q];
        return ent.labels?.pt?.value || ent.labels?.en?.value || q;
      });
    }

    const celebridade = {
      Nome_artistico: nomeArtistico,
      Nome_completo: nomeCompleto,
      Sexo: sexo,
      Data_nascimento: dataNascimento,
      Categoria: categorias.join(", "),
    };

    res.json(celebridade);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: "Erro no servidor" });
  }
});

/* -------------------- CRUD COMPLETO -------------------- */

// CREATE → POST /jogadores
app.post("/jogadores", (req, res) => {
  const jogadores = carregarJogadores();

  const novo = req.body;

  novo.id = jogadores.length > 0 ? jogadores[jogadores.length - 1].id + 1 : 1;

  jogadores.push(novo);
  salvarJogadores(jogadores);

  res.status(201).json(novo);
});

// READ → GET /jogadores
app.get("/jogadores", (req, res) => {
  res.json(carregarJogadores());
});

// READ por ID → GET /jogadores/:id
app.get("/jogadores/:id", (req, res) => {
  const jogadores = carregarJogadores();
  const jogador = jogadores.find((j) => j.id === parseInt(req.params.id));

  if (!jogador) return res.status(404).json({ erro: "Jogador não encontrado" });

  res.json(jogador);
});

// UPDATE → PUT /jogadores/:id
app.put("/jogadores/:id", (req, res) => {
  const jogadores = carregarJogadores();
  const id = parseInt(req.params.id);

  const idx = jogadores.findIndex((j) => j.id === id);

  if (idx === -1)
    return res.status(404).json({ erro: "Jogador não encontrado" });

  jogadores[idx] = { ...jogadores[idx], ...req.body };

  salvarJogadores(jogadores);

  res.json(jogadores[idx]);
});

// DELETE → DELETE /jogadores/:id
app.delete("/jogadores/:id", (req, res) => {
  const jogadores = carregarJogadores();
  const id = parseInt(req.params.id);

  const novos = jogadores.filter((j) => j.id !== id);

  if (novos.length === jogadores.length)
    return res.status(404).json({ erro: "Jogador não encontrado" });

  salvarJogadores(novos);

  res.json({ mensagem: "Jogador removido" });
});

/* -------------------- INICIAR SERVIDOR -------------------- */

const port = 3000;
app.listen(port, () =>
  console.log(`API com CRUD rodando em http://localhost:${port}`)
);
