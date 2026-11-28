const dotenv = require("dotenv");

dotenv.config();

// Datas do resumo (mes corrente, rotulos de hora) seguem o fuso da usina
process.env.TZ = process.env.TZ || "America/Sao_Paulo";

// O Render define RENDER=true; la o segredo do JWT e sempre obrigatorio
const producao = process.env.NODE_ENV === "production" || Boolean(process.env.RENDER);

if (producao && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET e obrigatorio em producao");
}

module.exports = {
  producao,
  porta: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI,
  // Segredo de desenvolvimento apenas para rodar local e testes
  jwtSecret: process.env.JWT_SECRET || "dev-somente-local-nao-usar-em-producao",
  jwtExpiracao: process.env.JWT_EXPIRACAO || "8h",
  corsOrigens: (process.env.CORS_ORIGINS || "*")
    .split(",")
    .map((origem) => origem.trim())
    .filter(Boolean),
  slaHoras: Number(process.env.SLA_HORAS) || 24,
};
