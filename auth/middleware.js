const jwt = require("jsonwebtoken");
const Usuario = require("../models/usuarioModel");
const { jwtSecret, jwtExpiracao } = require("../config/env");

function gerarToken(usuario) {
  return jwt.sign({ sub: String(usuario._id), perfil: usuario.perfil }, jwtSecret, {
    expiresIn: jwtExpiracao,
    algorithm: "HS256",
  });
}

// Recarrega o usuario a cada requisicao para que bloqueios e trocas de perfil valham na hora
async function autenticar(req, res, next) {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  if (tipo !== "Bearer" || !token) {
    return res.status(401).json({ mensagem: "Faça login para continuar" });
  }

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ mensagem: "Sessão expirada. Entre novamente" });
  }

  const usuario = await Usuario.findById(payload.sub);
  if (!usuario || usuario.status !== "aprovado") {
    return res.status(401).json({ mensagem: "Sessão inválida. Entre novamente" });
  }

  req.usuario = usuario;
  next();
}

function permitir(...perfis) {
  return (req, res, next) => {
    if (!perfis.includes(req.usuario.perfil)) {
      return res.status(403).json({ mensagem: "Você não tem permissão para esta ação" });
    }
    next();
  };
}

function ehEquipe(usuario) {
  return usuario.perfil === "tecnico" || usuario.perfil === "admin";
}

module.exports = { gerarToken, autenticar, permitir, ehEquipe };
