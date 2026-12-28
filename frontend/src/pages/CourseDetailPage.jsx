import {
  ArrowLeft,
  Award,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import api, { extractApiError, extractBlobError, triggerBlobDownload } from '../lib/api';
import {
  canManageCourse,
  formatBytes,
  formatDate,
  formatDateTime,
} from '../lib/format';

export default function CourseDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [course, setCourse] = useState(null);
  const [enrolments, setEnrolments] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [grades, setGrades] = useState([]);
  const [tab, setTab] = useState('assignments');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);

  // Assignment modal
  const [assignModal, setAssignModal] = useState(false);
  const [editingAssign, setEditingAssign] = useState(null);
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    dueAt: '',
    maxScore: 100,
  });

  // Upload submission modal
  const [uploadTarget, setUploadTarget] = useState(null); // { assignment, existingSubmission }
  const [selectedFile, setSelectedFile] = useState(null);

  // Grade modal
  const [gradeTarget, setGradeTarget] = useState(null); // { submission, existingGrade }
  const [gradeForm, setGradeForm] = useState({ score: '', feedback: '' });

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const courseRes = await api.get(`/courses/${id}`);
      setCourse(courseRes.data.data);

      const [enrRes, subRes, grdRes] = await Promise.all([
        api.get(`/courses/${id}/enrolments`).catch(() => ({ data: { data: [] } })),
        api.get(`/courses/${id}/submissions`).catch(() => ({ data: { data: [] } })),
        api.get(`/courses/${id}/grades`).catch(() => ({ data: { data: [] } })),
      ]);
      setEnrolments(enrRes.data.data || []);
      setSubmissions(subRes.data.data || []);
      setGrades(grdRes.data.data || []);

      try {
        const asgRes = await api.get(`/courses/${id}/assignments`);
        setAssignments(asgRes.data.data || []);
      } catch {
        setAssignments([]);
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load course details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const manageable = canManageCourse(user, course);
  const mySubmissionByAssign = new Map(
    submissions
      .filter((s) => s.studentId === user?.id)
      .map((s) => [s.assignmentId, s])
  );
  const myEnrolment = enrolments.find((e) => e.studentId === user?.id);

  const tabs = [
    { key: 'assignments', label: `Assignments (${assignments.length})`, Icon: ClipboardList },
    { key: 'submissions', label: `Submissions (${submissions.length})`, Icon: FileText },
    { key: 'grades', label: `Grades (${grades.length})`, Icon: Award },
    { key: 'enrolments', label: `Enrolments (${enrolments.length})`, Icon: Users },
  ];
  if (manageable) {
    tabs.push({ key: 'csv', label: 'Gradebook CSV', Icon: FileSpreadsheet });
  }

  const handleEnrolSelf = async () => {
    setError(null);
    setNotice('');
    try {
      await api.post('/enrolments', { courseId: id, status: 'active' });
      setNotice('Enrolled in course.');
      await fetchAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not enrol'));
    }
  };

  const openCreateAssign = () => {
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    setEditingAssign(null);
    setAssignForm({
      title: '',
      description: '',
      dueAt: nextWeek.toISOString().slice(0, 16),
      maxScore: 100,
    });
    setModalError(null);
    setAssignModal(true);
  };

  const openEditAssign = (a) => {
    setEditingAssign(a);
    setAssignForm({
      title: a.title,
      description: a.description || '',
      dueAt: new Date(a.dueAt).toISOString().slice(0, 16),
      maxScore: a.maxScore,
    });
    setModalError(null);
    setAssignModal(true);
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const payload = {
        title: assignForm.title.trim(),
        description: assignForm.description.trim(),
        dueAt: new Date(assignForm.dueAt).toISOString(),
        maxScore: Number(assignForm.maxScore),
      };
      if (editingAssign) {
        await api.patch(`/assignments/${editingAssign.id}`, payload);
        setNotice(`Updated assignment "${payload.title}".`);
      } else {
        await api.post('/assignments', { ...payload, courseId: id });
        setNotice(`Created assignment "${payload.title}".`);
      }
      setAssignModal(false);
      await fetchAll();
    } catch (err) {
      setModalError(extractApiError(err, 'Could not save assignment'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAssign = async (a) => {
    if (!window.confirm(`Delete assignment "${a.title}"?`)) return;
    setError(null);
    setNotice('');
    try {
      await api.delete(`/assignments/${a.id}`);
      setNotice(`Deleted "${a.title}".`);
      await fetchAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete assignment'));
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setModalError({ message: 'Please choose a file to upload.', details: [] });
      return;
    }
    setSaving(true);
    setModalError(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      if (uploadTarget.existingSubmission) {
        await api.put(`/submissions/${uploadTarget.existingSubmission.id}`, fd);
        setNotice('Submission file replaced.');
      } else {
        fd.append('assignmentId', uploadTarget.assignment.id);
        await api.post('/submissions', fd);
        setNotice('Submission uploaded successfully.');
      }
      setUploadTarget(null);
      setSelectedFile(null);
      await fetchAll();
    } catch (err) {
      setModalError(extractApiError(err, 'Upload failed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSubmission = async (sub) => {
    setError(null);
    try {
      await triggerBlobDownload(`/submissions/${sub.id}/file`, sub.fileName);
    } catch (err) {
      setError(await extractBlobError(err, 'Failed to download submission'));
    }
  };

  const handleDeleteSubmission = async (sub) => {
    if (!window.confirm(`Delete submission "${sub.fileName}"?`)) return;
    setError(null);
    setNotice('');
    try {
      await api.delete(`/submissions/${sub.id}`);
      setNotice('Submission deleted.');
      await fetchAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete submission'));
    }
  };

  const openGradeModal = (submission, existingGrade = null) => {
    setGradeTarget({ submission, existingGrade });
    setGradeForm({
      score: existingGrade ? String(existingGrade.score) : '',
      feedback: existingGrade ? existingGrade.feedback || '' : '',
    });
    setModalError(null);
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const payload = {
        score: Number(gradeForm.score),
        feedback: gradeForm.feedback.trim(),
      };
      if (gradeTarget.existingGrade) {
        await api.patch(`/grades/${gradeTarget.existingGrade.id}`, payload);
        setNotice('Grade updated.');
      } else {
        await api.post('/grades', {
          ...payload,
          submissionId: gradeTarget.submission.id,
        });
        setNotice('Grade recorded.');
      }
      setGradeTarget(null);
      await fetchAll();
    } catch (err) {
      setModalError(extractApiError(err, 'Could not save grade'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGrade = async (g) => {
    if (!window.confirm('Delete this grade?')) return;
    setError(null);
    setNotice('');
    try {
      await api.delete(`/grades/${g.id}`);
      setNotice('Grade deleted.');
      await fetchAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete grade'));
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      await triggerBlobDownload(`/courses/${id}/gradebook.csv`, `gradebook-${id}.csv`);
      setNotice('Gradebook CSV downloaded via stream pipeline.');
    } catch (err) {
      setError(await extractBlobError(err, 'Failed to export gradebook CSV'));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <EmptyState loading title="Loading course workspace..." />;
  }
  if (!course) {
    return (
      <div className="space-y-4">
        <Alert variant="error" message={error?.message || 'Course not found'} />
        <Link to="/courses" className="text-sm font-semibold text-indigo-600 hover:underline">
          ← Back to courses
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Courses
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{course.title}</h1>
            <p className="text-sm text-slate-500">
              {course.department} · {course.credits} credits · Faculty: {course.facultyName} · Starts{' '}
              {formatDate(course.startDate)}
            </p>
            {course.description && (
              <p className="max-w-2xl pt-1 text-sm text-slate-600">{course.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {course.enrolmentCount} / {course.capacity} seats filled
            </span>
            {user?.role === 'student' && !myEnrolment && course.seatsLeft > 0 && (
              <button
                type="button"
                onClick={handleEnrolSelf}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Enrol Now
              </button>
            )}
          </div>
        </div>
      </div>

      {error && <Alert variant="error" message={error.message} details={error.details} />}
      {notice && <Alert variant="success" message={notice} />}

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              tab === key
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Assignments Tab */}
      {tab === 'assignments' && (
        <div className="space-y-4">
          {manageable && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openCreateAssign}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                New Assignment
              </button>
            </div>
          )}

          {assignments.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No assignments visible"
              description={
                user?.role === 'student' && !myEnrolment
                  ? 'Enrol in this course to view assignments and upload submissions.'
                  : 'No assignments have been published for this course yet.'
              }
            />
          ) : (
            <div className="space-y-3">
              {assignments.map((a) => {
                const mySub = mySubmissionByAssign.get(a.id);
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">{a.title}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            a.isPastDue
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {a.isPastDue ? 'Closed' : 'Open'}
                        </span>
                      </div>
                      {a.description && <p className="text-sm text-slate-500">{a.description}</p>}
                      <p className="text-xs text-slate-400">
                        Due: {formatDateTime(a.dueAt)} · Max score: {a.maxScore}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {user?.role === 'student' && !a.isPastDue && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTarget({ assignment: a, existingSubmission: mySub || null });
                            setSelectedFile(null);
                            setModalError(null);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {mySub ? 'Replace File' : 'Upload Submission'}
                        </button>
                      )}

                      {manageable && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditAssign(a)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAssign(a)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Submissions Tab */}
      {tab === 'submissions' && (
        submissions.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No submissions yet"
            description="Student file uploads for this course will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Assignment</th>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">File</th>
                  <th className="px-5 py-3">Submitted</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{sub.assignmentTitle}</td>
                    <td className="px-5 py-3.5 text-slate-600">{sub.studentName}</td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {sub.fileName}
                      <span className="ml-1.5 text-xs text-slate-400">
                        ({formatBytes(sub.fileSize)})
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                      {formatDateTime(sub.submittedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      {sub.grade ? (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                          {sub.grade.score} / {sub.maxScore}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadSubmission(sub)}
                          title="Download file"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {manageable && (
                          <button
                            type="button"
                            onClick={() => openGradeModal(sub, sub.grade)}
                            className="whitespace-nowrap rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            {sub.grade ? 'Edit Grade' : 'Grade'}
                          </button>
                        )}
                        {user?.role === 'student' && !sub.grade && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSubmission(sub)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Grades Tab */}
      {tab === 'grades' && (
        grades.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No grades recorded"
            description="Grades assigned by faculty will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Assignment</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Feedback</th>
                  <th className="px-5 py-3">Graded At</th>
                  {manageable && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {grades.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{g.studentName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{g.assignmentTitle}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-emerald-700">
                      {g.score} / {g.maxScore}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{g.feedback || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{formatDate(g.gradedAt)}</td>
                    {manageable && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteGrade(g)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Enrolments Tab */}
      {tab === 'enrolments' && (
        enrolments.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No enrolments yet"
            description="Students enrolled in this course will be listed here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Enrolled On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrolments.map((enr) => (
                  <tr key={enr.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{enr.studentName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{enr.studentEmail}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          enr.status === 'active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {enr.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{formatDate(enr.enrolledAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* CSV Gradebook Stream Tab (Faculty / Admin Only) */}
      {tab === 'csv' && manageable && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Streaming CSV Gradebook Export</h2>
              <p className="max-w-xl text-sm text-slate-500">
                Streams all graded submissions directly from MongoDB using a Mongoose cursor piped
                through a Node.js Transform stream with formula-injection protection.
              </p>
            </div>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Gradebook CSV
            </button>
          </div>
        </div>
      )}

      {/* Assignment Create/Edit Modal */}
      {assignModal && (
        <Modal
          title={editingAssign ? 'Edit Assignment' : 'New Assignment'}
          onClose={() => setAssignModal(false)}
        >
          <form onSubmit={handleSaveAssign} className="space-y-4">
            {modalError && (
              <Alert variant="error" message={modalError.message} details={modalError.details} />
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={assignForm.title}
                onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Due Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={assignForm.dueAt}
                  onChange={(e) => setAssignForm({ ...assignForm, dueAt: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Max Score
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={10000}
                  value={assignForm.maxScore}
                  onChange={(e) => setAssignForm({ ...assignForm, maxScore: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Instructions
              </label>
              <textarea
                rows={3}
                value={assignForm.description}
                onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignModal(false)}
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
                Save Assignment
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Upload Submission Modal */}
      {uploadTarget && (
        <Modal
          title={
            uploadTarget.existingSubmission
              ? `Replace Submission — ${uploadTarget.assignment.title}`
              : `Upload Submission — ${uploadTarget.assignment.title}`
          }
          onClose={() => setUploadTarget(null)}
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            {modalError && (
              <Alert variant="error" message={modalError.message} details={modalError.details} />
            )}
            <p className="text-xs text-slate-500">
              Maximum file size: 5 MB. Files are stored securely and only accessible to you, course
              faculty, and admins.
            </p>
            <input
              type="file"
              required
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-slate-300 p-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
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
                {uploadTarget.existingSubmission ? 'Replace File' : 'Upload File'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Grade Modal */}
      {gradeTarget && (
        <Modal
          title={`Grade — ${gradeTarget.submission.studentName}`}
          onClose={() => setGradeTarget(null)}
        >
          <form onSubmit={handleSaveGrade} className="space-y-4">
            {modalError && (
              <Alert variant="error" message={modalError.message} details={modalError.details} />
            )}
            <p className="text-xs text-slate-500">
              {gradeTarget.submission.assignmentTitle} · File: {gradeTarget.submission.fileName} ·
              Max Score: {gradeTarget.submission.maxScore}
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Score
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.5"
                max={gradeTarget.submission.maxScore || 10000}
                value={gradeForm.score}
                onChange={(e) => setGradeForm({ ...gradeForm, score: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Feedback
              </label>
              <textarea
                rows={3}
                value={gradeForm.feedback}
                onChange={(e) => setGradeForm({ ...gradeForm, feedback: e.target.value })}
                placeholder="Constructive feedback for the student"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGradeTarget(null)}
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
                Save Grade
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
