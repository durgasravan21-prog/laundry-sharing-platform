function containsDangerousKeys(obj, depth = 0) {
  if (depth > 8 || obj === null || obj === undefined) return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => containsDangerousKeys(item, depth + 1));
  }
  if (typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      if (
        key.startsWith('$') ||
        key.includes('.') ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        return true;
      }
      if (containsDangerousKeys(obj[key], depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

export function sanitizeInputsMiddleware(req, res, next) {
  if (
    containsDangerousKeys(req.body) ||
    containsDangerousKeys(req.query) ||
    containsDangerousKeys(req.params)
  ) {
    return res.status(400).json({ error: 'Invalid characters or operator keys in request.' });
  }
  next();
}
