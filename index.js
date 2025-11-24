import express from "express"; // Framework para criar a API
import cors from "cors"; // Permite requisições do front-end

const app = express();
app.use(cors()); // Habilita CORS
app.use(express.json()); // Permite receber JSON no body

// Busca o QID do jogador na Wikidata
async function buscarQID(nome) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    nome
  )}&language=pt&format=json`;
  const resp = await fetch(url);
  const j = await resp.json();
  if (!j.search || j.search.length === 0) return null;
  return j.search[0].id; // Retorna o ID da primeira correspondência
}

// Busca os dados completos do jogador pelo QID
async function buscarDadosWikidata(qid) {
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&languages=pt|en&props=labels|aliases|claims&format=json`;
  const resp = await fetch(url);
  const j = await resp.json();
  return j.entities[qid]; // Retorna o objeto da entidade
}

// Rota GET /buscar?nome=nomeDoJogador
app.get("/buscar", async (req, res) => {
  const nome = req.query.nome;
  if (!nome) return res.status(400).json({ erro: "Envie ?nome=" });

  try {
    const qid = await buscarQID(nome); // Busca QID
    if (!qid)
      return res.status(404).json({ erro: "Celebridade não encontrada" });

    const entidade = await buscarDadosWikidata(qid); // Busca dados

    // Nome artístico
    const nomeArtistico =
      entidade.labels?.pt?.value || entidade.labels?.en?.value || nome;

    // Nome completo
    let nomeCompleto = null;
    if (entidade.claims?.P1477?.[0]?.mainsnak?.datavalue?.value?.text) {
      nomeCompleto = entidade.claims.P1477[0].mainsnak.datavalue.value.text;
    } else if (entidade.aliases?.pt?.length > 0) {
      nomeCompleto = entidade.aliases.pt[0].value;
    } else {
      nomeCompleto = entidade.labels?.pt?.value || entidade.labels?.en?.value;
    }

    // Sexo
    const sexoQid = entidade.claims?.P21?.[0]?.mainsnak?.datavalue?.value?.id;
    let sexo = null;
    if (sexoQid) {
      const respSexo = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${sexoQid}&props=labels&languages=pt|en&format=json`
      );
      const js = await respSexo.json();
      const entSexo = js.entities[sexoQid];
      sexo = entSexo.labels?.pt?.value || entSexo.labels?.en?.value || sexoQid;
      sexo = sexo.charAt(0).toUpperCase() + sexo.slice(1).toLowerCase();
    }

    // Data de nascimento
    const nascimentoVal =
      entidade.claims?.P569?.[0]?.mainsnak?.datavalue?.value?.time;
    let dataNascimento = null;
    if (nascimentoVal) {
      const m = nascimentoVal.match(/(\d{4}-\d{2}-\d{2})/);
      dataNascimento = m ? m[1] : nascimentoVal;
    }

    // Categoria / Ocupações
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

    // Monta objeto final
    const celebridade = {
      id: qid,
      Nome_artistico: nomeArtistico,
      Nome_completo: nomeCompleto,
      Sexo: sexo,
      Data_nascimento: dataNascimento,
      Categoria: categorias.join(", ") || null,
    };

    res.json([celebridade]); // Retorna JSON para o front-end
  } catch (err) {
    console.error("Erro no servidor:", err);
    res.status(500).json({ erro: "Erro interno do servidor" });
  }
});

// Inicializa o servidor na porta 3000
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API rodando em http://localhost:${port}`));
