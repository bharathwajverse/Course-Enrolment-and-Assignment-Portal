import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..');

export const ROLES = ['admin', 'faculty', 'student'];
export const USER_STATUSES = ['active', 'suspended'];
export const ENROLMENT_STATUSES = ['active', 'withdrawn'];
export const SAFE_USER_FIELDS = 'name email role status createdAt updatedAt';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const JWT_ISSUER = 'lg4-portal';

export function resolveFromRoot(targetPath) {
  return path.isAbsolute(targetPath)
    ? targetPath
    : path.resolve(PROJECT_ROOT, targetPath);
}

export function getLogDir() {
  return resolveFromRoot(process.env.LOG_DIR || 'logs');
}

export function getUploadDir() {
  return resolveFromRoot(process.env.UPLOAD_DIR || 'uploads');
}
