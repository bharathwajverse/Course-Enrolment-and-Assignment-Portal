export const ROLE_BADGE_STYLES = {
  admin: 'bg-purple-100 text-purple-800 border-purple-200',
  faculty: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  student: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const USER_STATUS_BADGE_STYLES = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  suspended: 'bg-red-100 text-red-700 border-red-200',
};

export const DEPT_BADGE_STYLES = {
  'Computer Science': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Data Science': 'bg-teal-50 text-teal-700 border-teal-200',
  Electronics: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function getId(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if (value._id) return String(value._id);
    if (value.id) return String(value.id);
  }
  return String(value);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateInput(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

export function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function canManageCourse(user, course) {
  if (!user || !course) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'faculty') {
    return getId(course.facultyId || course.faculty) === getId(user);
  }
  return false;
}
