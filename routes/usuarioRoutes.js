const express = require("express");
const router = express.Router();
const usuarioController = require("../controllers/usuarioController");
const { autenticar, permitir } = require("../auth/middleware");

router.use(autenticar);

router.get("/", permitir("tecnico", "admin"), usuarioController.getAllUsuarios);
router.get("/:id", usuarioController.getUsuarioById);
router.post("/", permitir("admin"), usuarioController.createUsuario);
router.put("/:id", usuarioController.updateUsuario);
router.delete("/:id", permitir("admin"), usuarioController.deleteUsuario);

router.patch("/:id/aprovar", permitir("admin"), usuarioController.aprovarUsuario);
router.patch("/:id/bloquear", permitir("admin"), usuarioController.bloquearUsuario);
router.get("/:id/chamados", usuarioController.getChamadosByUsuario);

module.exports = router;
