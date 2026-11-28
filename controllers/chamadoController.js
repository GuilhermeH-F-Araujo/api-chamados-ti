const Chamado = require("../models/chamadoModel");
const Usuario = require("../models/usuarioModel");
const { PRIORIDADES, STATUS_CHAMADO, CATEGORIAS } = Chamado;
const { ehEquipe } = require("../auth/middleware");
const { validar, escolher, ErroValidacao } = require("../validators");
const { slaHoras } = require("../config/env");

const CAMPOS_USUARIO = "nome email setor";

const POPULAR_CHAMADO = [
  { path: "usuario", select: CAMPOS_USUARIO },
  { path: "responsavel", select: CAMPOS_USUARIO },
  { path: "comentarios.autor", select: CAMPOS_USUARIO },
  { path: "historico.por", select: CAMPOS_USUARIO },
];

const PESO_PRIORIDADE = { Alta: 0, Media: 1, Baixa: 2 };

// Usuario comum enxerga apenas os proprios chamados
function escopo(req) {
  return ehEquipe(req.usuario) ? {} : { usuario: req.usuario._id };
}

function ehDono(req, chamado) {
  const idDono = chamado.usuario?._id ?? chamado.usuario;
  return String(idDono) === String(req.usuario._id);
}

function semPermissao(res) {
  return res.status(403).json({ mensagem: "Você não tem permissão para esta ação" });
}

function naoEncontrado(res) {
  return res.status(404).json({ mensagem: "Chamado não encontrado" });
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function carregar(req, res) {
  const chamado = await Chamado.findById(req.params.id);
  if (!chamado) {
    naoEncontrado(res);
    return null;
  }
  if (!ehEquipe(req.usuario) && !ehDono(req, chamado)) {
    semPermissao(res);
    return null;
  }
  return chamado;
}

async function responderPopulado(res, chamado, status = 200) {
  await chamado.populate(POPULAR_CHAMADO);
  res.status(status).json(chamado);
}

exports.POPULAR_CHAMADO = POPULAR_CHAMADO;

exports.getAllChamados = async (req, res) => {
  const filtro = escopo(req);
  const { status, prioridade, categoria, busca, ordem } = req.query;
  if (status) filtro.status = validar.statusChamado(status);
  if (prioridade) filtro.prioridade = validar.prioridade(prioridade);
  if (categoria) filtro.categoria = validar.categoria(categoria);
  if (typeof busca === "string" && busca.trim()) {
    const termo = new RegExp(escaparRegex(busca.trim().slice(0, 100)), "i");
    filtro.$or = [{ titulo: termo }, { descricao: termo }];
  }

  const chamados = await Chamado.find(filtro)
    .sort({ dataAbertura: ordem === "antigos" ? 1 : -1 })
    .populate(POPULAR_CHAMADO);

  if (ordem === "prioridade") {
    chamados.sort((a, b) => PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade]);
  }
  res.json(chamados);
};

exports.getChamadoById = async (req, res) => {
  const chamado = await carregar(req, res);
  if (chamado) await responderPopulado(res, chamado);
};

exports.createChamado = async (req, res) => {
  const corpo = req.body || {};
  const dados = {
    titulo: validar.titulo(corpo.titulo),
    descricao: validar.descricao(corpo.descricao),
    prioridade: validar.prioridade(corpo.prioridade),
    ...escolher(corpo, { categoria: validar.categoria }),
    usuario: req.usuario._id,
  };

  // Equipe pode abrir em nome de outra pessoa
  if (ehEquipe(req.usuario) && corpo.usuario && String(corpo.usuario) !== String(req.usuario._id)) {
    if (!(await Usuario.exists({ _id: corpo.usuario }))) {
      throw new ErroValidacao("Usuário solicitante não encontrado");
    }
    dados.usuario = corpo.usuario;
  }

  const novoChamado = new Chamado({
    ...dados,
    historico: [{ status: "Aberto", por: req.usuario._id }],
  });
  await novoChamado.save();
  await responderPopulado(res, novoChamado, 201);
};

exports.updateChamado = async (req, res) => {
  const chamado = await carregar(req, res);
  if (!chamado) return;

  const regras = {
    titulo: validar.titulo,
    descricao: validar.descricao,
    prioridade: validar.prioridade,
    categoria: validar.categoria,
  };

  if (!ehEquipe(req.usuario)) {
    if (chamado.status !== "Aberto") {
      return res.status(403).json({ mensagem: "Só é possível editar chamados ainda abertos" });
    }
    chamado.set(escolher(req.body, regras));
  } else {
    const corpo = req.body || {};
    chamado.set(escolher(corpo, regras));
    if (corpo.responsavel !== undefined) {
      if (corpo.responsavel === null || corpo.responsavel === "") {
        chamado.responsavel = null;
      } else {
        const responsavel = await Usuario.findById(corpo.responsavel);
        if (!responsavel || !ehEquipe(responsavel)) {
          throw new ErroValidacao("O responsável precisa ser um técnico ou admin");
        }
        chamado.responsavel = responsavel._id;
      }
    }
    if (corpo.status !== undefined) {
      chamado.mudarStatus(validar.statusChamado(corpo.status), req.usuario._id);
    }
  }

  await chamado.save();
  await responderPopulado(res, chamado);
};

exports.mudarStatus = async (req, res) => {
  const status = validar.statusChamado(req.body?.status);
  const chamado = await carregar(req, res);
  if (!chamado) return;
  chamado.mudarStatus(status, req.usuario._id);
  await chamado.save();
  await responderPopulado(res, chamado);
};

exports.assumirChamado = async (req, res) => {
  const chamado = await carregar(req, res);
  if (!chamado) return;
  chamado.responsavel = req.usuario._id;
  if (chamado.status === "Aberto") chamado.mudarStatus("Em andamento", req.usuario._id);
  await chamado.save();
  await responderPopulado(res, chamado);
};

exports.comentarChamado = async (req, res) => {
  const texto = validar.comentario(req.body?.texto);
  const chamado = await carregar(req, res);
  if (!chamado) return;
  chamado.comentarios.push({ autor: req.usuario._id, texto });
  await chamado.save();
  await responderPopulado(res, chamado, 201);
};

exports.deleteChamado = async (req, res) => {
  const chamado = await carregar(req, res);
  if (!chamado) return;
  const admin = req.usuario.perfil === "admin";
  if (!admin && !(ehDono(req, chamado) && chamado.status === "Aberto")) {
    return semPermissao(res);
  }
  await chamado.deleteOne();
  res.status(204).end();
};

// Listas prontas usadas pelos atalhos do app

exports.getChamadosAbertos = async (req, res) => {
  const chamados = await Chamado.find({ ...escopo(req), status: "Aberto" })
    .sort({ dataAbertura: -1 })
    .populate(POPULAR_CHAMADO);
  res.json(chamados);
};

exports.getChamadosAltaPrioridade = async (req, res) => {
  const chamados = await Chamado.find({ ...escopo(req), prioridade: "Alta" })
    .sort({ dataAbertura: -1 })
    .populate(POPULAR_CHAMADO);
  res.json(chamados);
};

// Resumo do dashboard

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const HORA = 3600 * 1000;

function contagem(chaves) {
  return Object.fromEntries(chaves.map((chave) => [chave, 0]));
}

// Cria baldes consecutivos terminando no periodo atual
function montarSerie(quantidade, inicioDoBalde, avancar, rotular, chamados) {
  const agora = new Date();
  const baldes = [];
  let inicio = inicioDoBalde(agora);
  for (let i = 0; i < quantidade - 1; i += 1) inicio = avancar(inicio, -1);
  for (let i = 0; i < quantidade; i += 1) {
    const fim = avancar(inicio, 1);
    baldes.push({ inicio, fim, rotulo: rotular(inicio), abertos: 0, resolvidos: 0 });
    inicio = fim;
  }
  const primeiro = baldes[0].inicio;
  const achar = (data) => {
    if (!data || data < primeiro) return null;
    return baldes.find((balde) => data >= balde.inicio && data < balde.fim) || null;
  };
  for (const chamado of chamados) {
    const aberto = achar(chamado.dataAbertura);
    if (aberto) aberto.abertos += 1;
    const resolvido = achar(chamado.dataResolucao);
    if (resolvido) resolvido.resolvidos += 1;
  }
  return baldes.map(({ rotulo, abertos, resolvidos }) => ({ rotulo, abertos, resolvidos }));
}

function calcularResumo(chamados) {
  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  const inicioAno = new Date(agora.getFullYear(), 0, 1);

  const porStatus = contagem(STATUS_CHAMADO);
  const porPrioridade = contagem(PRIORIDADES);
  const porCategoria = contagem(CATEGORIAS);
  let abertosAltaPrioridade = 0;
  let resolvidosMes = 0;
  let resolvidosMesAnterior = 0;
  let somaHoras = 0;
  let qtdResolvidos = 0;
  let slaTotal = 0;
  let slaDentro = 0;

  for (const chamado of chamados) {
    porStatus[chamado.status] += 1;
    porPrioridade[chamado.prioridade] += 1;
    porCategoria[chamado.categoria || "Outros"] += 1;
    const ativo = chamado.status === "Aberto" || chamado.status === "Em andamento";
    if (ativo && chamado.prioridade === "Alta") abertosAltaPrioridade += 1;

    const resolucao = chamado.dataResolucao;
    if (!resolucao) continue;
    const horas = (resolucao - chamado.dataAbertura) / HORA;
    somaHoras += horas;
    qtdResolvidos += 1;
    if (resolucao >= inicioMes) resolvidosMes += 1;
    else if (resolucao >= inicioMesAnterior) resolvidosMesAnterior += 1;
    if (resolucao >= inicioAno) {
      slaTotal += 1;
      if (horas <= slaHoras) slaDentro += 1;
    }
  }

  return {
    total: chamados.length,
    porStatus,
    porPrioridade,
    porCategoria,
    abertosAltaPrioridade,
    resolvidosMes,
    resolvidosMesAnterior,
    tempoMedioResolucaoHoras: qtdResolvidos ? Math.round((somaHoras / qtdResolvidos) * 10) / 10 : null,
    metaSla: {
      percentual: slaTotal ? Math.round((slaDentro / slaTotal) * 100) : 0,
      dentro: slaDentro,
      total: slaTotal,
      limiteHoras: slaHoras,
    },
    serie: {
      dia: montarSerie(
        24,
        (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()),
        (d, n) => new Date(d.getTime() + n * HORA),
        (d) => `${String(d.getHours()).padStart(2, "0")}h`,
        chamados,
      ),
      semana: montarSerie(
        7,
        (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()),
        (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n),
        (d) => DIAS[d.getDay()],
        chamados,
      ),
      mes: montarSerie(
        12,
        (d) => new Date(d.getFullYear(), d.getMonth(), 1),
        (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1),
        (d) => MESES[d.getMonth()],
        chamados,
      ),
      ano: montarSerie(
        5,
        (d) => new Date(d.getFullYear(), 0, 1),
        (d, n) => new Date(d.getFullYear() + n, 0, 1),
        (d) => String(d.getFullYear()),
        chamados,
      ),
    },
  };
}

exports.calcularResumo = calcularResumo;

exports.getResumo = async (req, res) => {
  const chamados = await Chamado.find(escopo(req))
    .select("status prioridade categoria dataAbertura dataResolucao")
    .lean();
  res.json(calcularResumo(chamados));
};
