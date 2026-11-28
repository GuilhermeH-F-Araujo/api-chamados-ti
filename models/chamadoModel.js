const mongoose = require("mongoose");

const PRIORIDADES = ["Baixa", "Media", "Alta"];
const STATUS_CHAMADO = ["Aberto", "Em andamento", "Resolvido", "Fechado"];
const CATEGORIAS = ["Hardware", "Software", "Rede", "Acesso", "Outros"];

const comentarioSchema = new mongoose.Schema({
  autor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  texto: { type: String, required: true, trim: true, maxlength: 2000 },
  criadoEm: { type: Date, default: Date.now },
});

const eventoHistoricoSchema = new mongoose.Schema({
  status: { type: String, enum: STATUS_CHAMADO, required: true },
  por: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
  em: { type: Date, default: Date.now },
});

const chamadoSchema = new mongoose.Schema(
  {
    titulo: {
      type: String,
      required: [true, "O título é obrigatório"],
      trim: true,
    },
    descricao: {
      type: String,
      required: [true, "A descrição é obrigatória"],
      trim: true,
    },
    prioridade: {
      type: String,
      enum: PRIORIDADES,
      required: [true, "A prioridade é obrigatória"],
    },
    status: {
      type: String,
      enum: STATUS_CHAMADO,
      default: "Aberto",
    },
    categoria: {
      type: String,
      enum: CATEGORIAS,
      default: "Outros",
    },
    dataAbertura: {
      type: Date,
      default: Date.now,
    },
    dataResolucao: {
      type: Date,
      default: null,
    },
    usuario: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
      required: [true, "O usuário é obrigatório"],
    },
    responsavel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
      default: null,
    },
    comentarios: { type: [comentarioSchema], default: [] },
    historico: { type: [eventoHistoricoSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Mantem dataResolucao coerente com o status
chamadoSchema.methods.mudarStatus = function (status, porId) {
  if (this.status === status) return false;
  this.status = status;
  this.historico.push({ status, por: porId });
  const finalizado = status === "Resolvido" || status === "Fechado";
  if (finalizado && !this.dataResolucao) this.dataResolucao = new Date();
  if (!finalizado) this.dataResolucao = null;
  return true;
};

const Chamado = mongoose.model("Chamado", chamadoSchema);

module.exports = Chamado;
module.exports.PRIORIDADES = PRIORIDADES;
module.exports.STATUS_CHAMADO = STATUS_CHAMADO;
module.exports.CATEGORIAS = CATEGORIAS;
