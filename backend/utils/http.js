/**
 * Create an Error instance annotated with an HTTP status code and optional details.
 * @param {number} statusCode
 * @param {string} message
 * @param {*} [details]
 * @returns {Error & { statusCode: number, details?: * }}
 */
export function createHttpError(statusCode, message, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (details !== undefined) err.details = details;
  return err;
}

/**
 * Check whether a value is a 24-character hexadecimal MongoDB ObjectId string.
 * @param {*} value
 * @returns {boolean}
 */
export function isValidObjectId(value) {
  return typeof value === 'string' && /^[a-fA-F0-9]{24}$/.test(value);
}

/**
 * Extract a string identifier from a raw ID or populated Mongoose document.
 * @param {*} value
 * @returns {string}
 */
export function getId(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if (value._id) return String(value._id);
    if (value.id) return String(value.id);
  }
  return String(value);
}

/**
 * Escape special regular expression characters in user-supplied search strings.
 * @param {*} value
 * @returns {string}
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Send a standardized JSON success response.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {*} data
 * @param {string} [message]
 * @param {object} [pagination]
 */
export function sendSuccess(res, statusCode, data, message, pagination) {
  const payload = { success: true, data };
  if (message !== undefined) payload.message = message;
  if (pagination !== undefined) payload.pagination = pagination;
  return res.status(statusCode).json(payload);
}

/**
 * Project a User document into a safe public object without sensitive fields.
 * @param {object | null | undefined} user
 * @returns {object | null}
 */
export function toSafeUser(user) {
  if (!user) return null;
  return {
    id: getId(user),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status || 'active',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
