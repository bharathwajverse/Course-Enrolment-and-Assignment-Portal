import { createHttpError } from '../utils/http.js';

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(createHttpError(401, 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        createHttpError(403, `Forbidden: requires role ${allowedRoles.join(' or ')}`)
      );
    }
    return next();
  };
}

export const requireAdmin = requireRole('admin');
