process.env.LIMITE_LOGIN = "1000";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../app");
const { semear } = require("../scripts/dados-seed");

let mongo;
const tokens = {};
const ids = {};

async function entrar(email, senha) {
  const res = await request(app).post("/api/auth/login").send({ email, senha });
  return res;
}

function como(perfil) {
  return { Authorization: `Bearer ${tokens[perfil]}` };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri("teste"));
  await semear({ quantidade: 30 });
  for (const [perfil, email, senha] of [
    ["admin", "admin@chamados.dev", "Admin@2026"],
    ["tecnico", "tecnico@chamados.dev", "Tecnico@2026"],
    ["usuario", "usuario@chamados.dev", "Usuario@2026"],
  ]) {
    const res = await entrar(email, senha);
    assert.equal(res.status, 200, `login ${perfil}`);
    tokens[perfil] = res.body.token;
    ids[perfil] = res.body.usuario._id;
  }
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test("saude responde sem login", async () => {
  const res = await request(app).get("/api/saude");
  assert.equal(res.status, 200);
  assert.equal(res.body.banco, "conectado");
});

test("CORS liberado para o app web", async () => {
  const res = await request(app)
    .options("/api/chamados")
    .set("Origin", "http://localhost:5173")
    .set("Access-Control-Request-Method", "POST");
  assert.equal(res.status, 204);
  assert.ok(res.headers["access-control-allow-origin"]);
});

test("login nunca devolve a senha e rejeita senha errada", async () => {
  const ok = await entrar("ADMIN@chamados.dev", "Admin@2026");
  assert.equal(ok.status, 200);
  assert.equal(ok.body.usuario.senha, undefined);
  const errado = await entrar("admin@chamados.dev", "errada123");
  assert.equal(errado.status, 401);
  const inexistente = await entrar("ninguem@chamados.dev", "qualquer123");
  assert.equal(inexistente.status, 401);
});

test("rotas exigem token", async () => {
  assert.equal((await request(app).get("/api/chamados")).status, 401);
  assert.equal((await request(app).get("/api/usuarios")).status, 401);
  const invalido = await request(app).get("/api/auth/me").set("Authorization", "Bearer abc");
  assert.equal(invalido.status, 401);
});

test("fluxo de aprovacao de login", async () => {
  const pendente = await entrar("pendente@chamados.dev", "Pendente@2026");
  assert.equal(pendente.status, 403);
  assert.equal(pendente.body.status, "pendente");

  const cadastro = await request(app)
    .post("/api/auth/registro")
    .send({ nome: "Novo Colaborador", email: "novo@chamados.dev", setor: "Aciaria", senha: "Senha@2026", perfil: "admin" });
  assert.equal(cadastro.status, 201);
  assert.equal(cadastro.body.usuario.status, "pendente");
  assert.equal(cadastro.body.usuario.perfil, "usuario", "cadastro publico nao escolhe perfil");

  const duplicado = await request(app)
    .post("/api/auth/registro")
    .send({ nome: "Outro", email: "novo@chamados.dev", setor: "TI", senha: "Senha@2026" });
  assert.equal(duplicado.status, 409);

  const lista = await request(app).get("/api/usuarios?status=pendente").set(como("admin"));
  assert.ok(lista.body.some((u) => u.email === "novo@chamados.dev"));

  const idNovo = cadastro.body.usuario._id;
  assert.equal((await request(app).patch(`/api/usuarios/${idNovo}/aprovar`).set(como("tecnico"))).status, 403);
  const aprovado = await request(app).patch(`/api/usuarios/${idNovo}/aprovar`).set(como("admin"));
  assert.equal(aprovado.body.status, "aprovado");
  const login = await entrar("novo@chamados.dev", "Senha@2026");
  assert.equal(login.status, 200);

  await request(app).patch(`/api/usuarios/${idNovo}/bloquear`).set(como("admin"));
  const bloqueado = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
  assert.equal(bloqueado.status, 401, "bloqueio vale na hora");
  assert.equal((await entrar("novo@chamados.dev", "Senha@2026")).body.status, "bloqueado");
});

test("permissoes de usuarios", async () => {
  assert.equal((await request(app).get("/api/usuarios").set(como("usuario"))).status, 403);
  assert.equal((await request(app).get(`/api/usuarios/${ids.admin}`).set(como("usuario"))).status, 403);
  assert.equal((await request(app).get(`/api/usuarios/${ids.usuario}`).set(como("usuario"))).status, 200);

  const auto = await request(app).put(`/api/usuarios/${ids.usuario}`).set(como("usuario")).send({ setor: "Aciaria", perfil: "admin" });
  assert.equal(auto.status, 200);
  assert.equal(auto.body.setor, "Aciaria");
  assert.equal(auto.body.perfil, "usuario", "usuario nao se promove");

  assert.equal((await request(app).delete(`/api/usuarios/${ids.admin}`).set(como("admin"))).status, 400);
  assert.equal((await request(app).put(`/api/usuarios/${ids.admin}`).set(como("admin")).send({ perfil: "usuario" })).status, 400);
});

test("ciclo de vida do chamado", async () => {
  const criado = await request(app)
    .post("/api/chamados")
    .set(como("usuario"))
    .send({ titulo: "Mouse sem resposta", descricao: "Parou de funcionar hoje cedo", prioridade: "Media", categoria: "Hardware", usuario: ids.admin });
  assert.equal(criado.status, 201);
  assert.equal(criado.body.usuario._id, ids.usuario, "usuario comum nao abre em nome de outro");
  assert.equal(criado.body.historico.length, 1);
  const id = criado.body._id;

  const invalido = await request(app).post("/api/chamados").set(como("usuario")).send({ titulo: "x", descricao: "y", prioridade: "Urgente" });
  assert.equal(invalido.status, 400);

  // usuario nao muda status pelo PUT
  const tentativa = await request(app).put(`/api/chamados/${id}`).set(como("usuario")).send({ status: "Fechado", titulo: "Mouse sem fio sem resposta" });
  assert.equal(tentativa.body.status, "Aberto");
  assert.equal(tentativa.body.titulo, "Mouse sem fio sem resposta");

  assert.equal((await request(app).patch(`/api/chamados/${id}/status`).set(como("usuario")).send({ status: "Resolvido" })).status, 403);

  const assumido = await request(app).patch(`/api/chamados/${id}/assumir`).set(como("tecnico"));
  assert.equal(assumido.body.status, "Em andamento");
  assert.equal(assumido.body.responsavel._id, ids.tecnico);

  assert.equal((await request(app).put(`/api/chamados/${id}`).set(como("usuario")).send({ titulo: "Outro titulo" })).status, 403);

  const comentado = await request(app).post(`/api/chamados/${id}/comentarios`).set(como("usuario")).send({ texto: "Obrigado" });
  assert.equal(comentado.status, 201);
  assert.equal(comentado.body.comentarios.at(-1).autor.nome, "Carla Nunes");

  const resolvido = await request(app).patch(`/api/chamados/${id}/status`).set(como("tecnico")).send({ status: "Resolvido" });
  assert.ok(resolvido.body.dataResolucao);
  const reaberto = await request(app).put(`/api/chamados/${id}`).set(como("tecnico")).send({ status: "Aberto" });
  assert.equal(reaberto.body.dataResolucao, null);
  assert.equal(reaberto.body.historico.length, 4);

  assert.equal((await request(app).patch(`/api/chamados/${id}/status`).set(como("tecnico")).send({ status: "Pausado" })).status, 400);
  assert.equal((await request(app).delete(`/api/chamados/${id}`).set(como("tecnico"))).status, 403);
  assert.equal((await request(app).delete(`/api/chamados/${id}`).set(como("admin"))).status, 204);
  assert.equal((await request(app).get(`/api/chamados/${id}`).set(como("admin"))).status, 404);
});

test("escopo: usuario so ve os proprios chamados", async () => {
  const meus = await request(app).get("/api/chamados").set(como("usuario"));
  assert.ok(meus.body.length > 0);
  assert.ok(meus.body.every((c) => c.usuario._id === ids.usuario));
  const todos = await request(app).get("/api/chamados").set(como("tecnico"));
  assert.ok(todos.body.length > meus.body.length);

  const alheio = todos.body.find((c) => c.usuario._id !== ids.usuario);
  assert.equal((await request(app).get(`/api/chamados/${alheio._id}`).set(como("usuario"))).status, 403);
  assert.equal((await request(app).get(`/api/usuarios/${alheio.usuario._id}/chamados`).set(como("usuario"))).status, 403);
});

test("filtros, busca e ordem", async () => {
  const altos = await request(app).get("/api/chamados?prioridade=Alta").set(como("admin"));
  assert.ok(altos.body.every((c) => c.prioridade === "Alta"));
  const busca = await request(app).get("/api/chamados?busca=vpn").set(como("admin"));
  assert.ok(busca.body.every((c) => /vpn/i.test(c.titulo + c.descricao)));
  const regex = await request(app).get("/api/chamados?busca=(.*").set(como("admin"));
  assert.equal(regex.status, 200);
  const ordem = await request(app).get("/api/chamados?ordem=prioridade").set(como("admin"));
  assert.equal(ordem.body[0].prioridade, "Alta");
  assert.equal((await request(app).get("/api/chamados?status=Xyz").set(como("admin"))).status, 400);
  assert.equal((await request(app).get("/api/chamados/abertos").set(como("admin"))).body.every((c) => c.status === "Aberto"), true);
  assert.equal((await request(app).get("/api/chamados/id-invalido").set(como("admin"))).status, 400);
});

test("mensagens no idioma pedido pelo Accept-Language", async () => {
  const pt = await request(app).post("/api/auth/login").send({ email: "admin@chamados.dev", senha: "errada123" });
  assert.equal(pt.body.mensagem, "Email ou senha inválidos");

  const en = await request(app)
    .post("/api/auth/login")
    .set("Accept-Language", "en-US,en;q=0.9")
    .send({ email: "admin@chamados.dev", senha: "errada123" });
  assert.equal(en.body.mensagem, "Invalid email or password");
  assert.equal(en.headers["content-language"], "en");

  const validacao = await request(app)
    .post("/api/chamados")
    .set(como("usuario"))
    .set("Accept-Language", "en")
    .send({ titulo: "x", descricao: "Descricao valida", prioridade: "Alta" });
  assert.equal(validacao.body.mensagem, "Title must be at least 3 characters");

  const opcao = await request(app).get("/api/chamados?status=Xyz").set(como("admin")).set("Accept-Language", "en");
  assert.match(opcao.body.mensagem, /^Invalid status\. Use: /);

  const pendente = await request(app)
    .post("/api/auth/login")
    .set("Accept-Language", "en")
    .send({ email: "pendente@chamados.dev", senha: "Pendente@2026" });
  assert.equal(pendente.body.status, "pendente", "campos alem da mensagem ficam iguais");
  assert.match(pendente.body.mensagem, /waiting for an administrator/);
});

test("resumo do dashboard", async () => {
  const res = await request(app).get("/api/chamados/resumo").set(como("admin"));
  assert.equal(res.status, 200);
  const r = res.body;
  assert.equal(r.serie.dia.length, 24);
  assert.equal(r.serie.semana.length, 7);
  assert.equal(r.serie.mes.length, 12);
  assert.equal(r.serie.ano.length, 5);
  const somaStatus = Object.values(r.porStatus).reduce((a, b) => a + b, 0);
  assert.equal(somaStatus, r.total);
  assert.ok(r.metaSla.percentual >= 0 && r.metaSla.percentual <= 100);
  const doUsuario = await request(app).get("/api/chamados/resumo").set(como("usuario"));
  assert.ok(doUsuario.body.total < r.total);
});
