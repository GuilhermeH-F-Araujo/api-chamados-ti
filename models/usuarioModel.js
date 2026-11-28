const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const PERFIS = ["usuario", "tecnico", "admin"];
const STATUS_CONTA = ["pendente", "aprovado", "bloqueado"];

const usuarioSchema = new mongoose.Schema(
  {
    nome: {
      type: String,
      required: [true, "O nome é obrigatório"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "O email é obrigatório"],
      unique: true,
      trim: true,
      lowercase: true,
    },
    setor: {
      type: String,
      required: [true, "O setor é obrigatório"],
      trim: true,
    },
    // Hash bcrypt. Nunca sai nas respostas
    senha: {
      type: String,
      select: false,
    },
    perfil: {
      type: String,
      enum: PERFIS,
      default: "usuario",
    },
    // Usuarios antigos (sem o campo) contam como aprovados
    status: {
      type: String,
      enum: STATUS_CONTA,
      default: "aprovado",
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.senha;
        delete ret.__v;
        return ret;
      },
    },
  },
);

usuarioSchema.pre("save", async function () {
  if (this.isModified("senha") && this.senha) {
    this.senha = await bcrypt.hash(this.senha, 10);
  }
});

usuarioSchema.methods.compararSenha = function (senha) {
  if (!this.senha) return Promise.resolve(false);
  return bcrypt.compare(senha, this.senha);
};

const Usuario = mongoose.model("Usuario", usuarioSchema);

module.exports = Usuario;
module.exports.PERFIS = PERFIS;
module.exports.STATUS_CONTA = STATUS_CONTA;
