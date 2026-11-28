// Sobe a API com um MongoDB em memoria e dados de exemplo. Nada e gravado em disco
process.env.LIMITE_LOGIN = process.env.LIMITE_LOGIN || "200";
const { MongoMemoryServer } = require("mongodb-memory-server");
const env = require("../config/env");
const { conectarBanco } = require("../config/db");
const app = require("../app");
const { semear } = require("./dados-seed");

async function iniciar() {
  const mongo = await MongoMemoryServer.create();
  await conectarBanco(mongo.getUri("chamados"));
  console.log("Seed", await semear());
  app.listen(env.porta, () => {
    console.log(`API local em http://localhost:${env.porta}/api`);
    console.log(`Documentacao em http://localhost:${env.porta}/documentacao/`);
  });
}

iniciar().catch((err) => {
  console.error(err);
  process.exit(1);
});
