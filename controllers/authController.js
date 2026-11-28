const bcrypt = require("bcryptjs");
const Usuario = require("../models/usuarioModel");
const { gerarToken } = require("../auth/middleware");
const { validar, ErroValidacao } = require("../validators");

// Hash fixo para gastar o mesmo tempo quando o email nao existe
const HASH_VAZIO = bcrypt.hashSync("senha-inexistente-para-tempo-constante", 10);

exports.login = async (req, res) => {
  const { email, senha } = req.body || {};
  if (typeof email !== "string" || typeof senha !== "string" || !email || !senha) {
    throw new ErroValidacao("Informe email e senha");
  }

  const usuario = await Usuario.findOne({ email: email.trim().toLowerCase() }).select("+senha");
  const senhaOk = usuario?.senha
    ? await usuario.compararSenha(senha)
    : (await bcrypt.compare(senha, HASH_VAZIO)) && false;

  if (!usuario || !senhaOk) {
    return res.status(401).json({ mensagem: "Email ou senha inválidos" });
  }
  if (usuario.status === "pendente") {
    return res.status(403).json({
      mensagem: "Seu cadastro está aguardando aprovação de um administrador",
      status: "pendente",
    });
  }
  if (usuario.status === "bloqueado") {
    return res.status(403).json({
      mensagem: "Seu acesso está bloqueado. Fale com a equipe de TI",
      status: "bloqueado",
    });
  }

  res.json({ token: gerarToken(usuario), usuario });
};

exports.registro = async (req, res) => {
  const corpo = req.body || {};
  const dados = {
    nome: validar.nome(corpo.nome),
    email: validar.email(corpo.email),
    setor: validar.setor(corpo.setor),
    senha: validar.senha(corpo.senha),
  };

  if (await Usuario.exists({ email: dados.email })) {
    return res.status(409).json({ mensagem: "Este email já está cadastrado" });
  }

  // Cadastro publico sempre entra como usuario pendente
  const usuario = await Usuario.create({ ...dados, perfil: "usuario", status: "pendente" });
  res.status(201).json({
    mensagem: "Cadastro recebido. Aguarde a aprovação de um administrador",
    usuario,
  });
};

exports.me = (req, res) => {
  res.json(req.usuario);
};
