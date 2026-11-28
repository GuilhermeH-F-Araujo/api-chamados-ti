const { PERFIS, STATUS_CONTA } = require("../models/usuarioModel");
const { PRIORIDADES, STATUS_CHAMADO, CATEGORIAS } = require("../models/chamadoModel");

class ErroValidacao extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.status = status;
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function texto(valor, campo, min, max) {
  if (typeof valor !== "string" || valor.trim().length < min) {
    throw new ErroValidacao(`${campo} deve ter ao menos ${min} caracteres`);
  }
  if (valor.trim().length > max) {
    throw new ErroValidacao(`${campo} deve ter no máximo ${max} caracteres`);
  }
  return valor.trim();
}

function opcao(valor, campo, opcoes) {
  if (!opcoes.includes(valor)) {
    throw new ErroValidacao(`${campo} inválido. Use: ${opcoes.join(", ")}`);
  }
  return valor;
}

const validar = {
  nome: (v) => texto(v, "Nome", 2, 80),
  setor: (v) => texto(v, "Setor", 2, 60),
  email(v) {
    const email = texto(v, "Email", 5, 120).toLowerCase();
    if (!EMAIL.test(email)) throw new ErroValidacao("Email inválido");
    return email;
  },
  // bcrypt ignora o que passa de 72 bytes
  senha(v) {
    if (typeof v !== "string" || v.length < 8) {
      throw new ErroValidacao("A senha deve ter ao menos 8 caracteres");
    }
    if (v.length > 72) throw new ErroValidacao("A senha deve ter no máximo 72 caracteres");
    return v;
  },
  perfil: (v) => opcao(v, "Perfil", PERFIS),
  statusConta: (v) => opcao(v, "Status da conta", STATUS_CONTA),
  titulo: (v) => texto(v, "Título", 3, 120),
  descricao: (v) => texto(v, "Descrição", 5, 5000),
  prioridade: (v) => opcao(v, "Prioridade", PRIORIDADES),
  statusChamado: (v) => opcao(v, "Status", STATUS_CHAMADO),
  categoria: (v) => opcao(v, "Categoria", CATEGORIAS),
  comentario: (v) => texto(v, "Comentário", 1, 2000),
};

// Copia apenas os campos permitidos que vieram no corpo, validando cada um
function escolher(corpo, regras) {
  const resultado = {};
  for (const [campo, validador] of Object.entries(regras)) {
    if (corpo && corpo[campo] !== undefined) resultado[campo] = validador(corpo[campo]);
  }
  return resultado;
}

module.exports = { ErroValidacao, validar, escolher };
