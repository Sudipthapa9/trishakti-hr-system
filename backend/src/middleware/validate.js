function invalid(res, error) {
  const fields = {};
  for (const issue of error.issues) {
    const name = issue.path[0];
    if (typeof name === "string" && /^[a-zA-Z][\w]{0,49}$/.test(name))
      fields[name] = "Check the value and format.";
  }
  res.locals.fields = fields;
  return res.sendStatus(422);
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return invalid(res, result.error);
    req.body = result.data;
    next();
  };
}

validate.invalid = invalid;
module.exports = validate;
