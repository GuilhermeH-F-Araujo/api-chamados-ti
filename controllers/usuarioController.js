const Usuario = require("../models/usuarioModel");
const Chamado = require("../models/chamadoModel");
const { ehEquipe } = require("../auth/middleware");
const { validar, escolher, ErroValidacao } = require("../validators");
const { POPULAR_CHAMADO } = require("./chamadoController");

function mesmoUsuario(req) {
  return String(req.usuario._id) === String(req.params.id);
}

function naoEncontrado(res) {
  return res.status(404).json({ mensagem: "Usuário não encontrado" });
}

exports.getAllUsuarios = async (req, res) => {
  const filtro = {};
  if (req.query.status) filtro.status = validar.statusConta(req.query.status);
  if (req.query.perfil) filtro.perfil = validar.perfil(req.query.perfil);
  const usuarios = await Usuario.find(filtro).sort({ createdAt: -1 });
  res.json(usuarios);
};

exports.getUsuarioById = async (req, res) => {
  if (!mesmoUsuario(req) && !ehEquipe(req.usuario)) {
    return res.status(403).json({ mensagem: "Você não tem permissão para esta ação" });
  }
  const usuario = await Usuario.findById(req.params.id);
  if (!usuario) return naoEncontrado(res);
  res.json(usuario);
};

exports.createUsuario = async (req, res) => {
  const corpo = req.body || {};
  const dados = {
    nome: validar.nome(corpo.nome),
    email: validar.email(corpo.email),
    setor: validar.setor(corpo.setor),
    ...escolher(corpo, { senha: validar.senha, perfil: validar.perfil }),
    status: "aprovado",
  };
  if (await Usuario.exists({ email: dados.email })) {
    return res.status(409).json({ mensagem: "Este email já está cadastrado" });
  }
  const novoUsuario = await Usuario.create(dados);
  res.status(201).json(novoUsuario);
};

exports.updateUsuario = async (req, res) => {
  const admin = req.usuario.perfil === "admin";
  if (!mesmoUsuario(req) && !admin) {
    return res.status(403).json({ mensagem: "Você não tem permissão para esta ação" });
  }

  const regras = { nome: validar.nome, setor: validar.setor, senha: validar.senha };
  if (admin) {
    Object.assign(regras, { email: validar.email, perfil: validar.perfil, status: validar.statusConta });
  }
  const dados = escolher(req.body, regras);

  // Evita que o admin se tranque fora do sistema
  if (admin && mesmoUsuario(req)) {
    if (dados.perfil && dados.perfil !== "admin") throw new ErroValidacao("Você não pode remover o próprio perfil de admin");
    if (dados.status && dados.status !== "aprovado") throw new ErroValidacao("Você não pode bloquear a própria conta");
  }

  const usuario = await Usuario.findById(req.params.id);
  if (!usuario) return naoEncontrado(res);
  if (dados.email && dados.email !== usuario.email && (await Usuario.exists({ email: dados.email }))) {
    return res.status(409).json({ mensagem: "Este email já está cadastrado" });
  }

  usuario.set(dados);
  await usuario.save();
  res.json(usuario);
};

async function mudarStatusConta(req, res, status) {
  if (mesmoUsuario(req)) throw new ErroValidacao("Você não pode alterar a própria conta");
  const usuario = await Usuario.findById(req.params.id);
  if (!usuario) return naoEncontrado(res);
  usuario.status = status;
  await usuario.save();
  res.json(usuario);
}

exports.aprovarUsuario = (req, res) => mudarStatusConta(req, res, "aprovado");
exports.bloquearUsuario = (req, res) => mudarStatusConta(req, res, "bloqueado");

exports.deleteUsuario = async (req, res) => {
  if (mesmoUsuario(req)) throw new ErroValidacao("Você não pode excluir a própria conta");
  const usuarioRemovido = await Usuario.findByIdAndDelete(req.params.id);
  if (!usuarioRemovido) return naoEncontrado(res);
  res.status(204).end();
};

exports.getChamadosByUsuario = async (req, res) => {
  if (!mesmoUsuario(req) && !ehEquipe(req.usuario)) {
    return res.status(403).json({ mensagem: "Você não tem permissão para esta ação" });
  }
  const chamados = await Chamado.find({ usuario: req.params.id })
    .sort({ dataAbertura: -1 })
    .populate(POPULAR_CHAMADO);
  // Contrato original responde 404 quando a lista esta vazia
  if (!chamados.length) {
    return res.status(404).json({ mensagem: "Nenhum chamado encontrado para este usuário" });
  }
  res.json(chamados);
};
