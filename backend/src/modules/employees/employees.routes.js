const router = require("express").Router();
const { z } = require("zod");
const requireSession = require("../../middleware/auth");
const requireRole = require("../../middleware/rbac");
const handlers = require("./employees.controller");
router.use(requireSession, requireRole("hr", "hr-head"), (req, res, next) => {
  res.set("Cache-Control", "no-store"); next();
});
router.param("id", (req, res, next, id) => {
  if (!z.string().uuid().safeParse(id).success) return res.status(400).json({ error: "Invalid employee identifier." });
  next();
});
router.get("/", handlers.list);
router.get("/:id", handlers.get);
router.get("/:id/history", handlers.history);
router.patch("/:id", require("../../middleware/validate")(require("./employees.schema").employeeSchema), handlers.update);
module.exports = router;
