const Usuario = require("../models/usuarioModel");
const Chamado = require("../models/chamadoModel");
const { migrar } = require("./migrar");

// Senhas de teste documentadas no release. Troque em uma base real
const USUARIOS_TESTE = [
  { nome: "Ana Ribeiro", email: "admin@chamados.dev", setor: "TI", senha: "Admin@2026", perfil: "admin", status: "aprovado" },
  { nome: "Bruno Matos", email: "tecnico@chamados.dev", setor: "TI", senha: "Tecnico@2026", perfil: "tecnico", status: "aprovado" },
  { nome: "Carla Nunes", email: "usuario@chamados.dev", setor: "Laminação", senha: "Usuario@2026", perfil: "usuario", status: "aprovado" },
  { nome: "Diego Prado", email: "pendente@chamados.dev", setor: "Logística", senha: "Pendente@2026", perfil: "usuario", status: "pendente" },
];

// Solicitantes sem senha, apenas para dar volume ao dashboard
const SOLICITANTES = [
  { nome: "Marina Couto", email: "marina.couto@chamados.dev", setor: "Aciaria" },
  { nome: "Rafael Antunes", email: "rafael.antunes@chamados.dev", setor: "Manutenção" },
  { nome: "Juliana Freitas", email: "juliana.freitas@chamados.dev", setor: "Financeiro" },
  { nome: "Otávio Lins", email: "otavio.lins@chamados.dev", setor: "Alto-forno" },
];

const MODELOS = [
  ["Notebook não liga após queda de energia", "Hardware", "Alta", "Depois da queda de energia de ontem o notebook não liga nem com o carregador conectado. LED da fonte acende."],
  ["Sem acesso à VPN fora da usina", "Rede", "Alta", "Ao conectar na VPN em casa aparece erro de autenticação. Preciso acessar o sistema de laudos."],
  ["Impressora da expedição imprimindo em branco", "Hardware", "Media", "A impressora térmica da expedição sai com as etiquetas em branco desde a troca do rolo."],
  ["Liberar acesso ao SAP para novo analista", "Acesso", "Media", "Novo analista começa segunda e precisa de acesso aos módulos MM e PP com perfil de consulta."],
  ["Excel travando ao abrir planilha de produção", "Software", "Baixa", "A planilha de produção diária trava o Excel quando abro as abas com tabela dinâmica."],
  ["Wi-Fi instável no galpão de laminação", "Rede", "Alta", "Os coletores perdem conexão várias vezes por hora na área da laminação a quente."],
  ["Senha do e-mail expirada", "Acesso", "Baixa", "Minha senha expirou e o link de redefinição não chega no celular cadastrado."],
  ["Monitor piscando na sala de controle", "Hardware", "Media", "O segundo monitor da estação 3 da sala de controle pisca a cada poucos segundos."],
  ["Instalar AutoCAD na estação de projetos", "Software", "Media", "Precisamos do AutoCAD 2026 instalado na estação de projetos da engenharia de manutenção."],
  ["Teclado com teclas falhando", "Hardware", "Baixa", "As teclas A, S e D falham com frequência no teclado da recepção."],
  ["Pasta compartilhada da qualidade sem permissão", "Acesso", "Media", "Não consigo gravar arquivos na pasta compartilhada da qualidade desde ontem."],
  ["Telefone IP sem linha", "Rede", "Media", "O ramal 4412 está sem linha desde a mudança de mesa."],
  ["Sistema de pesagem fora do ar", "Software", "Alta", "O sistema da balança rodoviária não abre e os caminhões estão parados na portaria."],
  ["Mouse sem fio sem resposta", "Hardware", "Baixa", "Mouse sem fio parou de responder mesmo com pilhas novas."],
  ["Atualizar Windows da estação do laboratório", "Software", "Baixa", "A estação do laboratório químico pede atualização pendente há semanas."],
  ["Câmera da portaria 2 sem imagem", "Rede", "Alta", "O monitoramento mostra tela preta na câmera da portaria 2."],
  ["Criar lista de distribuição do turno C", "Outros", "Baixa", "Precisamos de uma lista de e-mail para os supervisores do turno C."],
  ["Coletor de dados não sincroniza", "Software", "Media", "O coletor do almoxarifado não sincroniza as movimentações com o sistema."],
];

const COMENTARIOS_EQUIPE = [
  "Recebido. Vou verificar no local ainda hoje.",
  "Identifiquei a causa. Aplicando a correção.",
  "Pode testar novamente, por favor?",
  "Peça de reposição solicitada ao almoxarifado.",
];
const COMENTARIOS_SOLICITANTE = ["Obrigado, funcionou.", "Ainda acontece de vez em quando.", "Testei e está tudo certo."];

const HORA = 3600 * 1000;

// Gerador deterministico para o seed sair igual sempre
function sorteador(semente) {
  let estado = semente;
  return () => {
    estado = (estado * 1664525 + 1013904223) % 4294967296;
    return estado / 4294967296;
  };
}

async function garantirUsuario(dados) {
  let usuario = await Usuario.findOne({ email: dados.email }).select("+senha");
  if (!usuario) usuario = new Usuario({ email: dados.email });
  usuario.set(dados);
  await usuario.save();
  return usuario;
}

function gerarChamados(solicitantes, tecnico, admin, quantidade) {
  const sortear = sorteador(42);
  const agora = Date.now();
  const chamados = [];

  for (let i = 0; i < quantidade; i += 1) {
    const [titulo, categoria, prioridade, descricao] = MODELOS[i % MODELOS.length];
    const solicitante = solicitantes[Math.floor(sortear() * solicitantes.length)];
    const responsavel = sortear() < 0.75 ? tecnico : admin;
    // Mais chamados nos meses recentes para a curva ter vida
    const diasAtras = Math.floor(Math.pow(sortear(), 1.6) * 360);
    const abertura = new Date(agora - diasAtras * 24 * HORA - Math.floor(sortear() * 10) * HORA);

    // So chamados recentes ficam em aberto; os antigos ja foram encerrados
    let destino;
    if (diasAtras < 3) destino = ["Aberto", "Aberto", "Em andamento"][Math.floor(sortear() * 3)];
    else if (diasAtras < 10) destino = sortear() < 0.4 ? "Em andamento" : "Resolvido";
    else destino = sortear() < 0.6 ? "Fechado" : "Resolvido";

    const historico = [{ status: "Aberto", por: solicitante._id, em: abertura }];
    const comentarios = [];
    let dataResolucao = null;
    let atribuido = null;

    if (destino !== "Aberto") {
      atribuido = responsavel._id;
      const inicio = new Date(abertura.getTime() + (0.3 + sortear() * 3) * HORA);
      historico.push({ status: "Em andamento", por: responsavel._id, em: inicio });
      comentarios.push({ autor: responsavel._id, texto: COMENTARIOS_EQUIPE[0], criadoEm: inicio });
    }
    if (destino === "Resolvido" || destino === "Fechado") {
      // Cerca de 75% resolvidos dentro de 24h
      const horas = sortear() < 0.75 ? 1 + sortear() * 20 : 26 + sortear() * 70;
      dataResolucao = new Date(abertura.getTime() + horas * HORA);
      if (dataResolucao.getTime() > agora) dataResolucao = new Date(agora - HORA);
      comentarios.push({
        autor: responsavel._id,
        texto: COMENTARIOS_EQUIPE[1 + Math.floor(sortear() * 3)],
        criadoEm: new Date(dataResolucao.getTime() - 0.5 * HORA),
      });
      historico.push({ status: "Resolvido", por: responsavel._id, em: dataResolucao });
      if (destino === "Fechado") {
        comentarios.push({
          autor: solicitante._id,
          texto: COMENTARIOS_SOLICITANTE[Math.floor(sortear() * COMENTARIOS_SOLICITANTE.length)],
          criadoEm: new Date(dataResolucao.getTime() + 2 * HORA),
        });
        historico.push({ status: "Fechado", por: solicitante._id, em: new Date(dataResolucao.getTime() + 2 * HORA) });
      }
    }

    chamados.push({
      titulo,
      descricao,
      categoria,
      prioridade,
      status: destino,
      dataAbertura: abertura,
      dataResolucao,
      usuario: solicitante._id,
      responsavel: atribuido,
      comentarios,
      historico,
      createdAt: abertura,
      updatedAt: dataResolucao || abertura,
    });
  }
  return chamados;
}

// Idempotente: atualiza os usuarios de teste e so cria chamados se ainda nao houver chamados de exemplo
async function semear({ quantidade = 64 } = {}) {
  await migrar();

  const contas = {};
  for (const dados of USUARIOS_TESTE) contas[dados.perfil + (dados.status === "pendente" ? "Pendente" : "")] = await garantirUsuario(dados);
  const extras = [];
  for (const dados of SOLICITANTES) extras.push(await garantirUsuario({ ...dados, perfil: "usuario", status: "aprovado" }));

  const solicitantes = [contas.usuario, contas.usuario, ...extras];
  const idsSeed = solicitantes.map((u) => u._id);
  const existentes = await Chamado.countDocuments({ usuario: { $in: idsSeed } });

  let criados = 0;
  if (existentes < 10) {
    const docs = gerarChamados(solicitantes, contas.tecnico, contas.admin, quantidade);
    await Chamado.insertMany(docs, { timestamps: false });
    criados = docs.length;
  }
  return { usuarios: USUARIOS_TESTE.length + SOLICITANTES.length, chamadosCriados: criados };
}

module.exports = { semear, USUARIOS_TESTE };
