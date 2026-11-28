// Completa campos novos em documentos antigos. Pode rodar varias vezes
const mongoose = require("mongoose");
const Usuario = require("../models/usuarioModel");
const Chamado = require("../models/chamadoModel");

async function migrar() {
  const u1 = await Usuario.updateMany({ perfil: { $exists: false } }, { $set: { perfil: "usuario" } });
  const u2 = await Usuario.updateMany({ status: { $exists: false } }, { $set: { status: "aprovado" } });
  const c1 = await Chamado.updateMany({ categoria: { $exists: false } }, { $set: { categoria: "Outros" } });
  const c2 = await Chamado.updateMany({ comentarios: { $exists: false } }, { $set: { comentarios: [] } });
  const c3 = await Chamado.updateMany({ historico: { $exists: false } }, { $set: { historico: [] } });
  const c4 = await Chamado.updateMany({ responsavel: { $exists: false } }, { $set: { responsavel: null } });
  // Chamados antigos ja finalizados ganham uma data de resolucao aproximada
  const c5 = await Chamado.updateMany(
    { status: { $in: ["Resolvido", "Fechado"] }, dataResolucao: { $in: [null, undefined] } },
    [{ $set: { dataResolucao: "$updatedAt" } }],
    { updatePipeline: true },
  );
  const c6 = await Chamado.updateMany({ dataResolucao: { $exists: false } }, { $set: { dataResolucao: null } });
  return {
    usuarios: u1.modifiedCount + u2.modifiedCount,
    chamados: c1.modifiedCount + c2.modifiedCount + c3.modifiedCount + c4.modifiedCount + c5.modifiedCount + c6.modifiedCount,
  };
}

module.exports = { migrar };

if (require.main === module) {
  const env = require("../config/env");
  mongoose
    .connect(env.mongoUri)
    .then(migrar)
    .then((resultado) => console.log("Migracao concluida", resultado))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
