// Authorize the roles loaded from the current staff session.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ error: "Invalid or missing token" });
    const claim = req.auth.realm_access?.roles;
    const roles = Array.isArray(claim) ? claim.filter(role => typeof role === "string") : [];
    const hasRole = allowedRoles.some((r) => roles.includes(r));
    // A valid identity without an allowed role receives 403, not 401.
    if (!hasRole) {
      return res.status(403).json({ error: "Forbidden" });
    }
    // Continue to the business handler only after the role check succeeds.
    next();
  };
}

module.exports = requireRole;
