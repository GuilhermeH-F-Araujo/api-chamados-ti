// Traduz o campo "mensagem" das respostas conforme o Accept-Language.
// O portugues e a fonte; o ingles e derivado aqui para nao espalhar textos pelos controllers.

const CAMPOS = {
  Nome: "Name",
  Setor: "Department",
  Email: "Email",
  Título: "Title",
  Descrição: "Description",
  Comentário: "Comment",
  Prioridade: "Priority",
  Status: "Status",
  Categoria: "Category",
  Perfil: "Role",
  "Status da conta": "Account status",
};

const FIXAS = {
  "Faça login para continuar": "Sign in to continue",
  "Sessão expirada. Entre novamente": "Your session expired. Sign in again",
  "Sessão inválida. Entre novamente": "Invalid session. Sign in again",
  "Você não tem permissão para esta ação": "You don't have permission for this action",
  "Informe email e senha": "Enter your email and password",
  "Email ou senha inválidos": "Invalid email or password",
  "Seu cadastro está aguardando aprovação de um administrador": "Your account is waiting for an administrator's approval",
  "Seu acesso está bloqueado. Fale com a equipe de TI": "Your access is blocked. Contact the IT team",
  "Este email já está cadastrado": "This email is already registered",
  "Cadastro recebido. Aguarde a aprovação de um administrador": "Sign-up received. Wait for an administrator's approval",
  "Usuário não encontrado": "User not found",
  "Você não pode remover o próprio perfil de admin": "You can't remove your own admin role",
  "Você não pode bloquear a própria conta": "You can't block your own account",
  "Você não pode alterar a própria conta": "You can't change your own account",
  "Você não pode excluir a própria conta": "You can't delete your own account",
  "Nenhum chamado encontrado para este usuário": "No tickets found for this user",
  "Chamado não encontrado": "Ticket not found",
  "Usuário solicitante não encontrado": "Requester not found",
  "O responsável precisa ser um técnico ou admin": "The assignee must be a technician or admin",
  "Só é possível editar chamados ainda abertos": "Only open tickets can be edited",
  "Muitas tentativas. Tente de novo em alguns minutos": "Too many attempts. Try again in a few minutes",
  "Muitos cadastros a partir desta rede. Tente mais tarde": "Too many sign-ups from this network. Try again later",
  "Rota não encontrada": "Route not found",
  "JSON inválido no corpo da requisição": "Invalid JSON in request body",
  "Corpo da requisição muito grande": "Request body too large",
  "Id inválido": "Invalid id",
  "Dados inválidos": "Invalid data",
  "Registro duplicado": "Duplicate record",
  "Erro interno do servidor": "Internal server error",
  "Email inválido": "Invalid email",
  "A senha deve ter ao menos 8 caracteres": "Password must be at least 8 characters",
  "A senha deve ter no máximo 72 caracteres": "Password must be at most 72 characters",
  "O título é obrigatório": "Title is required",
  "A descrição é obrigatória": "Description is required",
  "A prioridade é obrigatória": "Priority is required",
  "O usuário é obrigatório": "User is required",
  "O nome é obrigatório": "Name is required",
  "O email é obrigatório": "Email is required",
  "O setor é obrigatório": "Department is required",
};

const PADROES = [
  [/^(.+) deve ter ao menos (\d+) caracteres$/, (m) => `${campo(m[1])} must be at least ${m[2]} characters`],
  [/^(.+) deve ter no máximo (\d+) caracteres$/, (m) => `${campo(m[1])} must be at most ${m[2]} characters`],
  [/^(.+) inválido\. Use: (.+)$/, (m) => `Invalid ${campo(m[1]).toLowerCase()}. Use: ${m[2]}`],
];

function campo(nome) {
  return CAMPOS[nome] || nome;
}

function traduzir(mensagem, idioma) {
  if (idioma !== "en" || typeof mensagem !== "string") return mensagem;
  if (FIXAS[mensagem]) return FIXAS[mensagem];
  for (const [regex, montar] of PADROES) {
    const achado = mensagem.match(regex);
    if (achado) return montar(achado);
  }
  return mensagem;
}

// Qualquer variante de ingles vira "en"; o resto fica em portugues
function idiomaDaRequisicao(req) {
  const preferido = (req.headers["accept-language"] || "").split(",")[0].trim().toLowerCase();
  return preferido.startsWith("en") ? "en" : "pt-BR";
}

function traduzirRespostas(req, res, next) {
  const idioma = idiomaDaRequisicao(req);
  req.idioma = idioma;
  res.setHeader("Content-Language", idioma);
  if (idioma === "en") {
    const json = res.json.bind(res);
    res.json = (corpo) => {
      if (corpo && typeof corpo === "object" && !Array.isArray(corpo) && typeof corpo.mensagem === "string") {
        corpo = { ...corpo, mensagem: traduzir(corpo.mensagem, idioma) };
      }
      return json(corpo);
    };
  }
  next();
}

module.exports = { traduzir, traduzirRespostas, idiomaDaRequisicao };
