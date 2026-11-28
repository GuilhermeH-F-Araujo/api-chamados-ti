const mongoose = require("mongoose");

async function conectarBanco(uri) {
  if (!uri) throw new Error("MONGO_URI nao definida");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log("MongoDB conectado com sucesso");
}

function bancoConectado() {
  return mongoose.connection.readyState === 1;
}

module.exports = { conectarBanco, bancoConectado };
