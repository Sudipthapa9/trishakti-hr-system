const jobsRoutes = require("./modules/jobs/jobs.routes");
const applicationsRoutes = require("./modules/applications/applications.routes");
const candidatesRoutes = require("./modules/candidates/candidates.routes");
const communicationsRoutes = require("./modules/communications/communications.routes");
const offersRoutes = require("./modules/offers/offers.routes");
const express = require("express");
const cors = require("cors");
const errorHandler = require("./middleware/errorHandler");

const app = express();
// Allow browser requests through the current development CORS policy.
const origin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
app.use(require("./middleware/api").api);
app.use(cors({ origin, maxAge: 600, exposedHeaders: ["X-Request-Id"], credentials: true }));
app.use((req, res, next) => {
  if (req.get("X-TSHR") && req.get("Origin") && req.get("Origin") !== origin)
    return res.sendStatus(403);
  next();
});
// Parse JSON before validation and route handlers inspect req.body.
app.use(express.json());
app.use("/api/auth", require("./routes/auth.routes"));

app.use("/api/jobs", jobsRoutes);
app.use("/api/screening", require("./routes/screening.routes"));
app.use("/api/applications", applicationsRoutes);
app.use("/api/candidates", candidatesRoutes);
app.use("/api/communications", communicationsRoutes);
app.use("/api/offers", offersRoutes);
app.use("/api/onboarding", require("./modules/onboarding/onboarding.routes"));
app.use("/api/employees", require("./modules/employees/employees.routes"));
app.use("/api/interviews", require("./modules/interviews/interviews.routes"));
app.use("/api/dashboard", require("./modules/dashboard/dashboard.routes"));
app.use("/api/onboarding/:id/documents", require("./modules/documents/documents.routes"));
// Register error handling last so upstream middleware errors reach it.
app.use((_req, res) => res.sendStatus(404));
app.use(errorHandler);

module.exports = app;
