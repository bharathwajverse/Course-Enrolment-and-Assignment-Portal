import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import api, { extractApiError } from '../lib/api';
import {
  canManageCourse,
  DEPT_BADGE_STYLES,
  formatDate,
  formatDateInput,
  getId,
} from '../lib/format';

const PAGE_LIMIT = 6;

const INITIAL_FORM = {
  title: '',
  department: 'Computer Science',
  description: '',
  credits: 4,
  capacity: 30,
  startDate: new Date().toISOString().slice(0, 10),
  facultyId: '',
};

export default function CoursesPage() {
  const { user } = useAuth();
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_LIMIT, total: 0 });
  const [myEnrolments, setMyEnrolments] = useState([]);
  const [facultyList, setFacultyList] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    department: '',
    seatsLeft: '',
    sort: 'startDate',
    order: 'asc',
    page: 1,
  });

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.search === searchInput.trim()
          ? prev
          : { ...prev, search: searchInput.trim(), page: 1 }
      );
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        sort: filters.sort,
        order: filters.order,
        page: filters.page,
        limit: PAGE_LIMIT,
      };
      if (filters.search) params.search = filters.search;
      if (filters.department) params.department = filters.department;
      if (filters.seatsLeft !== '') params.seatsLeft = filters.seatsLeft;

      const requests = [api.get('/courses', { params })];
      if (user?.role === 'student') {
        requests.push(api.get('/enrolments'));
      } else if (user?.role === 'admin') {
        requests.push(api.get('/admin/users'));
      }

      const [coursesRes, extraRes] = await Promise.all(requests);
      setCourses(coursesRes.data.data || []);
      setPagination(coursesRes.data.pagination || { page: filters.page, limit: PAGE_LIMIT, total: 0 });

      if (user?.role === 'student' && extraRes) {
        setMyEnrolments(extraRes.data.data || []);
      }
      if (user?.role === 'admin' && extraRes) {
        setFacultyList((extraRes.data.data || []).filter((u) => u.role === 'faculty'));
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load courses'));
    } finally {
      setLoading(false);
    }
  }, [filters, user?.role]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const enrolmentByCourse = new Map(myEnrolments.map((e) => [e.courseId, e]));
  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / PAGE_LIMIT));

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...INITIAL_FORM,
      facultyId: facultyList[0]?.id || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (course) => {
    setEditing(course);
    setForm({
      title: course.title || '',
      department: course.department || '',
      description: course.description || '',
      credits: course.credits ?? 4,
      capacity: course.capacity ?? 30,
      startDate: formatDateInput(course.startDate),
      facultyId: course.facultyId || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        title: form.title.trim(),
        department: form.department.trim(),
        description: form.description.trim(),
        credits: Number(form.credits),
        capacity: Number(form.capacity),
        startDate: form.startDate,
      };
      if (editing) {
        await api.patch(`/courses/${getId(editing)}`, payload);
        setNotice(`Updated "${payload.title}".`);
      } else {
        if (user?.role === 'admin' && form.facultyId) {
          payload.facultyId = form.facultyId;
        }
        await api.post('/courses', payload);
        setNotice(`Created "${payload.title}".`);
      }
      setModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormError(extractApiError(err, 'Could not save course'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (course) => {
    if (!window.confirm(`Delete course "${course.title}"?`)) return;
    setError(null);
    setNotice('');
    try {
      await api.delete(`/courses/${getId(course)}`);
      setNotice(`Deleted "${course.title}".`);
      await fetchData();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete course'));
    }
  };

  const handleEnrol = async (course) => {
    const id = getId(course);
    setBusyId(id);
    setError(null);
    setNotice('');
    try {
      await api.post('/enrolments', { courseId: id, status: 'active' });
      setNotice(`Enrolled in "${course.title}".`);
      await fetchData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to enrol'));
    } finally {
      setBusyId('');
    }
  };

  const handleToggleEnrolment = async (course, enrolment) => {
    const nextStatus = enrolment.status === 'active' ? 'withdrawn' : 'active';
    setBusyId(getId(course));
    setError(null);
    setNotice('');
    try {
      await api.patch(`/enrolments/${enrolment.id}`, { status: nextStatus });
      setNotice(
        nextStatus === 'active'
          ? `Re-enrolled in "${course.title}".`
          : `Withdrew from "${course.title}".`
      );
      await fetchData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to update enrolment'));
    } finally {
      setBusyId('');
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setFilters({
      search: '',
      department: '',
      seatsLeft: '',
      sort: 'startDate',
      order: 'asc',
      page: 1,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Courses</h1>
          <p className="text-sm text-slate-500">
            Browse the course catalog, manage enrolments, and open coursework.
          </p>
        </div>

        {(user?.role === 'faculty' || user?.role === 'admin') && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Course
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search title or faculty..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <input
          type="text"
          value={filters.department}
          onChange={(e) =>
            setFilters((p) => ({ ...p, department: e.target.value, page: 1 }))
          }
          placeholder="Department"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />

        <input
          type="number"
          min="0"
          value={filters.seatsLeft}
          onChange={(e) =>
            setFilters((p) => ({ ...p, seatsLeft: e.target.value, page: 1 }))
          }
          placeholder="Min seats left"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />

        <select
          value={`${filters.sort}:${filters.order}`}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':');
            setFilters((p) => ({ ...p, sort, order, page: 1 }));
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        >
          <option value="startDate:asc">Start Date (Earliest)</option>
          <option value="startDate:desc">Start Date (Latest)</option>
          <option value="enrolmentCount:desc">Most Enrolled</option>
          <option value="enrolmentCount:asc">Least Enrolled</option>
        </select>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {error && <Alert variant="error" message={error.message} details={error.details} />}
      {notice && <Alert variant="success" message={notice} />}

      {loading ? (
        <EmptyState loading title="Loading courses..." />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No matching courses"
          description="Try clearing your search filters or create a new course."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => {
              const id = getId(course);
              const manageable = canManageCourse(user, course);
              const enrolment = enrolmentByCourse.get(id);
              const filledPct = Math.min(
                100,
                course.capacity > 0 ? Math.round((course.enrolmentCount / course.capacity) * 100) : 0
              );

              return (
                <div
                  key={id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-indigo-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          DEPT_BADGE_STYLES[course.department] ||
                          'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {course.department}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {course.credits} credits
                      </span>
                    </div>

                    <Link
                      to={`/courses/${id}`}
                      className="mt-3 block text-lg font-bold leading-snug text-slate-900 hover:text-indigo-600"
                    >
                      {course.title}
                    </Link>

                    <p className="mt-1.5 line-clamp-2 text-sm text-slate-500">
                      {course.description || 'No description provided.'}
                    </p>

                    <div className="mt-4 space-y-2 text-xs text-slate-600">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {course.facultyName || 'Faculty'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(course.startDate)}
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-[11px] font-medium">
                          <span className="text-slate-600">
                            {course.enrolmentCount} / {course.capacity} enrolled
                          </span>
                          <span
                            className={
                              course.seatsLeft > 0 ? 'text-emerald-600' : 'text-red-600'
                            }
                          >
                            {course.seatsLeft} {course.seatsLeft === 1 ? 'seat' : 'seats'} left
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              course.seatsLeft === 0 ? 'bg-red-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${filledPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      to={`/courses/${id}`}
                      className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Open course →
                    </Link>

                    <div className="flex items-center gap-1.5">
                      {user?.role === 'student' && (
                        enrolment ? (
                          <button
                            type="button"
                            disabled={busyId === id}
                            onClick={() => handleToggleEnrolment(course, enrolment)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                              enrolment.status === 'active'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            {enrolment.status === 'active' ? 'Enrolled' : 'Re-enrol'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === id || course.seatsLeft === 0}
                            onClick={() => handleEnrol(course)}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500"
                          >
                            {course.seatsLeft === 0 ? 'Full' : 'Enrol'}
                          </button>
                        )
                      )}

                      {manageable && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(course)}
                            title="Edit course"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(course)}
                            title="Delete course"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination.total > PAGE_LIMIT && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <span className="text-slate-500">
                Page <span className="font-semibold text-slate-900">{filters.page}</span> of{' '}
                <span className="font-semibold text-slate-900">{totalPages}</span> ({pagination.total} courses)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={filters.page <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: p.page - 1 }))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={filters.page >= totalPages}
                  onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Course Modal */}
      {modalOpen && (
        <Modal
          title={editing ? 'Edit Course' : 'Create Course'}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <Alert variant="error" message={formError.message} details={formError.details} />
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Cloud Native APIs"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Credits
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={40}
                  value={form.credits}
                  onChange={(e) => setForm({ ...form, credits: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Seat Capacity
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={100000}
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            {!editing && user?.role === 'admin' && (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Faculty Owner
                </label>
                <select
                  required
                  value={form.facultyId}
                  onChange={(e) => setForm({ ...form, facultyId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">Select faculty member...</option>
                  {facultyList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.email})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Course overview and key topics"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save Changes' : 'Create Course'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
