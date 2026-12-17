/**
 * Handles authentication and unexpected errors without exposing internal error details to API clients.
 */
function errorHandler(err, req, res, next) {
  // Record the internal error server-side; return a generic message to the client.
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}

module.exports = errorHandler;
