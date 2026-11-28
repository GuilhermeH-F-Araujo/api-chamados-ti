const express = require("express");
const router = express.Router();
const chamadoController = require("../controllers/chamadoController");
const { autenticar, permitir } = require("../auth/middleware");

router.use(autenticar);

// Rotas fixas antes do /:id para nao conflitar
router.get("/resumo", chamadoController.getResumo);
router.get("/abertos", chamadoController.getChamadosAbertos);
router.get("/alta-prioridade", chamadoController.getChamadosAltaPrioridade);

// CRUD padrao
router.get("/", chamadoController.getAllChamados);
router.get("/:id", chamadoController.getChamadoById);
router.post("/", chamadoController.createChamado);
router.put("/:id", chamadoController.updateChamado);
router.delete("/:id", chamadoController.deleteChamado);

// Fluxo de atendimento
router.patch("/:id/status", permitir("tecnico", "admin"), chamadoController.mudarStatus);
router.patch("/:id/assumir", permitir("tecnico", "admin"), chamadoController.assumirChamado);
router.post("/:id/comentarios", chamadoController.comentarChamado);

module.exports = router;
