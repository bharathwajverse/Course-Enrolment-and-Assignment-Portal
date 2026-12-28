import {
  BookOpen,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import api, { extractApiError } from '../lib/api';
import {
  formatDate,
  getId,
  ROLE_BADGE_STYLES,
  USER_STATUS_BADGE_STYLES,
} from '../lib/format';

function statusCodeClass(code) {
  const num = Number(code);
  if (num >= 500) return 'bg-red-500/20 text-red-300 border-red-500/30';
  if (num >= 400) return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  return 'bg-slate-700 text-slate-200 border-slate-600';
}

export default function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const currentUserId = getId(currentUser);

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState({ entries: [], total: 0 });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  const [facultyModal, setFacultyModal] = useState(false);
  const [facultyForm, setFacultyForm] = useState({ name: '', email: '', password: '' });
  const [creatingFaculty, setCreatingFaculty] = useState(false);
  const [facultyError, setFacultyError] = useState(null);

  const fetchAll = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes, logsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/admin/logs', { params: { limit: 60 } }),
      ]);
      setStats(statsRes.data.data);
      setUsers(usersRes.data.data || []);
      setLogs(logsRes.data.data || { entries: [], total: 0 });
    } catch (err) {
      setError(extractApiError(err, 'Failed to load admin dashboard'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleToggleStatus = async (account) => {
    const id = getId(account);
    if (id === currentUserId) return;
    const nextStatus = account.status === 'suspended' ? 'active' : 'suspended';
    setUpdatingId(id);
    setError(null);
    setNotice('');
    try {
      await api.patch(`/admin/users/${id}/status`, { status: nextStatus });
      setNotice(`${account.name} marked as ${nextStatus}.`);
      await fetchAll({ isRefresh: true });
    } catch (err) {
      setError(extractApiError(err, 'Failed to update account status'));
    } finally {
      setUpdatingId('');
    }
  };

  const handleCreateFaculty = async (e) => {
    e.preventDefault();
    setCreatingFaculty(true);
    setFacultyError(null);
    try {
      await api.post('/admin/faculty', {
        name: facultyForm.name.trim(),
        email: facultyForm.email.trim(),
        password: facultyForm.password,
      });
      setFacultyModal(false);
      setFacultyForm({ name: '', email: '', password: '' });
      setNotice('Faculty account created successfully.');
      await fetchAll({ isRefresh: true });
    } catch (err) {
      setFacultyError(extractApiError(err, 'Could not create faculty account'));
    } finally {
      setCreatingFaculty(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs.entries || [];
    return (logs.entries || []).filter((e) =>
      JSON.stringify(e).toLowerCase().includes(q)
    );
  }, [logs.entries, logSearch]);

  const kpis = [
    { label: 'Total Users', value: stats?.totalUsers, Icon: Users, accent: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
    { label: 'Active Users', value: stats?.activeUsers, Icon: UserCheck, accent: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
    { label: 'Suspended', value: stats?.suspendedUsers, Icon: UserX, accent: 'bg-red-50 text-red-600 border-red-100' },
    { label: 'Courses', value: stats?.totalCourses, Icon: BookOpen, accent: 'bg-purple-50 text-purple-600 border-purple-100' },
    { label: 'Submissions', value: stats?.totalSubmissions, Icon: FileText, accent: 'bg-amber-50 text-amber-600 border-amber-100' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Platform Admin Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Manage faculty/student accounts, platform health stats, and async error logs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFacultyError(null);
              setFacultyModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Faculty
          </button>
          <button
            type="button"
            onClick={() => fetchAll({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <Alert variant="error" message={error.message} details={error.details} />}
      {notice && <Alert variant="success" message={notice} />}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map(({ label, value, Icon, accent }) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? '—' : value ?? 0}
              </p>
            </div>
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accent}`}>
              <Icon className="h-5 w-5" />
            </span>
          </div>
        ))}
      </div>

      {/* Users Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">User Accounts</h2>
            <p className="text-xs text-slate-500">Suspend or reactivate access immediately.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name or email..."
                className="rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {['all', 'admin', 'faculty', 'student'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                    roleFilter === r
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <EmptyState loading title="Loading users..." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((account) => {
                  const id = getId(account);
                  const isSelf = id === currentUserId;
                  const isSuspended = account.status === 'suspended';
                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-900">
                        {account.name}
                        {isSelf && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                            You
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{account.email}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            ROLE_BADGE_STYLES[account.role] || ''
                          }`}
                        >
                          {account.role}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            USER_STATUS_BADGE_STYLES[account.status || 'active'] || ''
                          }`}
                        >
                          {account.status || 'active'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                        {formatDate(account.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf || updatingId === id}
                          onClick={() => handleToggleStatus(account)}
                          className={`rounded-lg border px-3 py-1 text-xs font-semibold disabled:opacity-40 ${
                            isSuspended
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {isSuspended ? 'Reactivate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Error Log Viewer */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">System Error Logs</h2>
              <p className="text-xs text-slate-500">
                {filteredLogs.length} of {logs.total || 0} recorded entries (redacted JSONL).
              </p>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter logs..."
              className="rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>
        <div className="p-5">
          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-200">
            {filteredLogs.length === 0 ? (
              <p className="py-6 text-center text-slate-400">No error logs recorded.</p>
            ) : (
              <ul className="space-y-2">
                {filteredLogs.map((entry, idx) => (
                  <li key={idx} className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-400">
                        {String(entry.timestamp || '').replace('T', ' ').slice(0, 19)}
                      </span>
                      {entry.statusCode && (
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${statusCodeClass(entry.statusCode)}`}>
                          {entry.statusCode}
                        </span>
                      )}
                      {entry.method && <span className="font-semibold text-sky-300">{entry.method}</span>}
                      {entry.path && <span className="break-all">{entry.path}</span>}
                    </div>
                    {entry.message && <div className="mt-1 text-slate-300">{entry.message}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Add Faculty Modal */}
      {facultyModal && (
        <Modal title="Create Faculty Account" onClose={() => setFacultyModal(false)}>
          <form onSubmit={handleCreateFaculty} className="space-y-4">
            {facultyError && (
              <Alert variant="error" message={facultyError.message} details={facultyError.details} />
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={facultyForm.name}
                onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Email
              </label>
              <input
                type="email"
                required
                value={facultyForm.email}
                onChange={(e) => setFacultyForm({ ...facultyForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Initial Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={facultyForm.password}
                onChange={(e) => setFacultyForm({ ...facultyForm, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFacultyModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingFaculty}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {creatingFaculty && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Faculty
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
