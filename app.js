const env = require("./config/env");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const swaggerUi = require("swagger-ui-express");
const { conectarBanco, bancoConectado } = require("./config/db");
const { ErroValidacao } = require("./validators");
const { traduzirRespostas } = require("./config/idioma");
const openapi = require("./openapi.json");
const authRoutes = require("./routes/authRoutes");
const usuarioRoutes = require("./routes/usuarioRoutes");
const chamadoRoutes = require("./routes/chamadoRoutes");

const app = express();

// Render fica atras de um proxy; necessario para o limite por IP
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: env.corsOrigens.includes("*") ? "*" : env.corsOrigens,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept-Language"],
    exposedHeaders: ["Content-Language"],
    maxAge: 86400,
  }),
);
app.use(traduzirRespostas);
app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
  res.json({ nome: "API de Chamados de TI", documentacao: "/documentacao/", saude: "/api/saude" });
});

app.get("/api/saude", (_req, res) => {
  res.json({ status: "ok", banco: bancoConectado() ? "conectado" : "desconectado" });
});

app.use(
  "/documentacao",
  swaggerUi.serve,
  swaggerUi.setup(openapi, { customSiteTitle: "Documentação" }),
);

app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuarioRoutes);
app.use("/api/chamados", chamadoRoutes);

app.use((_req, res) => {
  res.status(404).json({ mensagem: "Rota não encontrada" });
});

// Express 5 encaminha erros de funcoes async para ca
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ErroValidacao) {
    return res.status(err.status).json({ mensagem: err.message });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ mensagem: "JSON inválido no corpo da requisição" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ mensagem: "Corpo da requisição muito grande" });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ mensagem: "Id inválido", erro: err.message });
  }
  if (err.name === "ValidationError") {
    const primeiro = Object.values(err.errors)[0];
    return res.status(400).json({ mensagem: primeiro?.message || "Dados inválidos", erro: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ mensagem: "Registro duplicado" });
  }
  console.error(err);
  res.status(500).json({
    mensagem: "Erro interno do servidor",
    ...(env.producao ? {} : { erro: err.message }),
  });
});

module.exports = app;

if (require.main === module) {
  app.listen(env.porta, () => console.log(`Servidor rodando na porta ${env.porta}`));
  conectarBanco(env.mongoUri).catch((err) => {
    console.error("Erro ao conectar ao MongoDB:", err.message);
    process.exit(1);
  });
}
