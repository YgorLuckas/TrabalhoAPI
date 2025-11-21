import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());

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

app.get("/buscar", async (req, res) => {
  const nome = req.query.nome;
  if (!nome) return res.status(400).json({ erro: "Envie ?nome=" });

  try {
    const qid = await buscarQID(nome);
    if (!qid)
      return res.status(404).json({ erro: "Celebridade não encontrada" });

    const entidade = await buscarDadosWikidata(qid);

    // Nome artístico
    const nomeArtistico =
      entidade.labels?.pt?.value || entidade.labels?.en?.value || nome;

    // Nome completo
    let nomeCompleto = null;
    if (entidade.claims?.P1477?.[0]?.mainsnak?.datavalue?.value?.text) {
      nomeCompleto = entidade.claims.P1477[0].mainsnak.datavalue.value.text; 
      console.log("LOG: Nome Completo de P1477:", nomeCompleto);
    } else {
      const aliases = entidade.aliases?.pt;
      if (aliases && aliases.length > 0) {
        nomeCompleto = aliases[0].value;
        console.log("LOG: Nome Completo de aliases:", nomeCompleto);
      } else {
        nomeCompleto = entidade.labels?.pt?.value || entidade.labels?.en?.value;
        console.log("LOG: Nome Completo de label:", nomeCompleto);
      }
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

    // Nascimento 
    const nascimentoVal =
      entidade.claims?.P569?.[0]?.mainsnak?.datavalue?.value?.time;
    let dataNascimento = null;
    if (nascimentoVal) {
      const m = nascimentoVal.match(/(\d{4}-\d{2}-\d{2})/);
      dataNascimento = m ? m[1] : nascimentoVal;
      console.log("LOG: Data Nascimento formatada:", dataNascimento);
    }

    // Categoria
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
      id: qid,
      Nome_artistico: nomeArtistico,
      Nome_completo: nomeCompleto,
      Sexo: sexo,
      Data_nascimento: dataNascimento,
      Categoria: categorias.join(", ") || null,
    };

    console.log(
      "LOG: Objeto final enviado:",
      JSON.stringify(celebridade, null, 2)
    );
    res.json([celebridade]);
  } catch (err) {
    console.error("Erro no servidor:", err);
    res.status(500).json({ erro: "Erro interno do servidor" });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API rodando em http://localhost:${port}`));
