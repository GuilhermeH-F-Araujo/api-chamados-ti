const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const authController = require("../controllers/authController");
const { autenticar } = require("../auth/middleware");

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LIMITE_LOGIN) || 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  // Login certo nao gasta tentativa
  skipSuccessfulRequests: true,
  message: { mensagem: "Muitas tentativas. Tente de novo em alguns minutos" },
});

const limiteRegistro = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.LIMITE_REGISTRO) || 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { mensagem: "Muitos cadastros a partir desta rede. Tente mais tarde" },
});

router.post("/login", limiteLogin, authController.login);
router.post("/registro", limiteRegistro, authController.registro);
router.get("/me", autenticar, authController.me);

module.exports = router;
