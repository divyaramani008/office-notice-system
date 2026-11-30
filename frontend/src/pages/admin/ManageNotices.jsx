import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Bell,
  LayoutDashboard,
  LogOut,
  Eye,
} from "lucide-react";

import NoticeForm from "../../components/notices/NoticeForm";
import NoticeDetailsModal from "../../components/notices/NoticeDetailsModal";
import API from "../../api/axios";
import socket from "../../api/socket";
import { useAuth } from "../../context/useAuth";

function ManageNotices() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [notices, setNotices] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingNotice, setEditingNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [viewingNotice, setViewingNotice] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Fetch all notices
  const fetchNotices = async () => {
  try {
    setError("");

    const response = await API.get("/notices/all");

    setNotices(response.data.notices || []);
  } catch (err) {
    setError(
      err.response?.data?.message || "Unable to fetch notices"
    );
  } finally {
    setLoading(false);
  }
};

useEffect(() => {
  let ignore = false;

  const loadNotices = async () => {
    try {
      const response = await API.get("/notices/all");

      if (!ignore) {
        setNotices(response.data.notices || []);
        setError("");
      }
    } catch (err) {
      if (!ignore) {
        setError(
          err.response?.data?.message || "Unable to fetch notices"
        );
      }
    } finally {
      if (!ignore) {
        setLoading(false);
      }
    }
  };

  loadNotices();

  return () => {
    ignore = true;
  };
}, []);

  // Live: employee read / acknowledged → refresh counts (and open popup)
  useEffect(() => {
    const refreshCounts = () => {
      API.get("/notices/all")
        .then(response => setNotices(response.data.notices || []))
        .catch(() => {});

      setRefreshKey(previous => previous + 1);
    };

    socket.on("notice_read", refreshCounts);
    socket.on("notice_acknowledged", refreshCounts);

    return () => {
      socket.off("notice_read", refreshCounts);
      socket.off("notice_acknowledged", refreshCounts);
    };
  }, []);

  // Logout
  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Create Notice
  const handleCreate = () => {
    setEditingNotice(null);
    setShowForm(true);
    setError("");
  };

  // Create or Update Notice
  const handleSubmit = async (formData) => {
    try {
      setSaving(true);
      setError("");

      const payload = {
        ...formData,
        // Expiry = END of the selected day (local time), so today's date stays valid till midnight
        expiresAt: formData.expiresAt
          ? new Date(`${formData.expiresAt}T23:59:59`).toISOString()
          : null,
      };

      if (editingNotice) {
        await API.put(
          `/notices/${editingNotice._id}`,
          payload
        );
      } else {
        await API.post("/notices", payload);
      }

      setShowForm(false);
      setEditingNotice(null);

      await fetchNotices();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to save notice"
      );
    } finally {
      setSaving(false);
    }
  };

  // Edit Notice
  const handleEdit = (notice) => {
    setEditingNotice(notice);
    setShowForm(true);
    setError("");
  };

  // Delete Notice
  const handleDelete = async (id) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this notice?"
    );

    if (!confirmDelete) return;

    try {
      setError("");

      await API.delete(`/notices/${id}`);

      setNotices((previous) =>
        previous.filter((notice) => notice._id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete notice"
      );
    }
  };

  // Search and Filter
  const filteredNotices = notices.filter((notice) => {
    const matchesSearch =
      notice.title?.toLowerCase().includes(search.toLowerCase()) ||
      notice.targetDepartment?.toLowerCase().includes(search.toLowerCase());

    const matchesPriority =
      priorityFilter === "All" ||
      notice.priority === priorityFilter;

    return matchesSearch && matchesPriority;
  });

  // Priority Styles
  const getPriorityStyle = (priority) => {
    switch (priority) {
      case "Urgent":
        return "bg-red-100 text-red-700";
      case "Important":
        return "bg-orange-100 text-orange-700";
      default:
        return "bg-green-100 text-green-700";
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-100">

      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white hidden lg:flex flex-col">

        <div className="p-6 border-b border-slate-700">
          <h1 className="text-2xl font-bold">OfficeNotice</h1>
          <p className="text-xs text-slate-400 mt-1">Admin Portal</p>
        </div>

        <nav className="flex-1 p-4 space-y-2">

          <button
            onClick={() => navigate("/admin/dashboard")}
            className="w-full flex items-center gap-3 p-3 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            <LayoutDashboard size={19} />
            Dashboard
          </button>

          <button
            onClick={() => navigate("/admin/notices")}
            className="w-full flex items-center gap-3 p-3 rounded-lg bg-blue-600"
          >
            <Bell size={19} />
            Manage Notices
          </button>

        </nav>

        <div className="p-4 border-t border-slate-700">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 text-slate-300 p-3 hover:text-white"
          >
            <LogOut size={19} />
            Logout
          </button>
        </div>

      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">

        {/* Header */}
        <header className="bg-white border-b px-6 md:px-8 py-5 flex justify-between items-center">

          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              Manage Notices
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Create and manage office announcements.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold">
              {user?.name?.charAt(0)?.toUpperCase() || "A"}
            </div>

            <div className="hidden sm:block">
              <p className="text-sm font-semibold">
                {user?.name || "Admin"}
              </p>
              <p className="text-xs text-slate-500">
                Administrator
              </p>
            </div>
          </div>

        </header>

        <div className="p-6 md:p-8">

          {/* Error */}
          {error && (
            <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-5">
              {error}
            </div>
          )}

          {/* Page Heading */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-7">

            <div>
              <h2 className="text-xl font-bold text-slate-800">
                All Notices ({notices.length})
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Manage published announcements.
              </p>
            </div>

            <button
              onClick={handleCreate}
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-lg text-sm font-semibold"
            >
              <Plus size={19} />
              Create Notice
            </button>

          </div>

          {/* Search and Filters */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 mb-6 flex flex-col sm:flex-row gap-4">

            <div className="relative flex-1">
              <Search
                size={19}
                className="absolute left-3 top-3 text-slate-400"
              />

              <input
                type="text"
                placeholder="Search by notice title or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-slate-200 rounded-lg py-2.5 pl-10 pr-4 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="All">All Priorities</option>
              <option value="Normal">Normal</option>
              <option value="Important">Important</option>
              <option value="Urgent">Urgent</option>
            </select>

          </div>

          {/* Notices Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">

            {loading ? (
              <div className="text-center py-12 text-blue-600 font-semibold">
                Loading notices...
              </div>
            ) : (
              <div className="overflow-x-auto">

                <table className="w-full text-left">

                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                    <tr>
                      <th className="px-6 py-4">Notice Details</th>
                      <th className="px-6 py-4">Department</th>
                      <th className="px-6 py-4">Priority</th>
                      <th className="px-6 py-4">Read</th>
                      <th className="px-6 py-4">Acknowledged</th>
                      <th className="px-6 py-4">Expiry Date</th>
                      <th className="px-6 py-4">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">

                    {filteredNotices.length > 0 ? (
                      filteredNotices.map((notice) => (
                        <tr
                          key={notice._id}
                          className="hover:bg-slate-50"
                        >

                          <td className="px-6 py-5 min-w-64">
                            <p className="font-semibold text-sm text-slate-800">
                              {notice.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                              {notice.description}
                            </p>
                          </td>

                          <td className="px-6 py-5 text-sm text-slate-600">
                            {notice.targetDepartment}
                          </td>

                          <td className="px-6 py-5">
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getPriorityStyle(notice.priority)}`}>
                              {notice.priority}
                            </span>
                          </td>

                          <td className="px-6 py-5 text-sm text-slate-700 whitespace-nowrap">
                            {notice.readCount || 0}/{notice.totalEmployees || 0}
                          </td>

                          <td className="px-6 py-5 text-sm whitespace-nowrap">
                            {notice.priority === "Normal" ? (
                              <span className="text-slate-400">Not required</span>
                            ) : (
                              <div className="min-w-24">
                                <span className="font-semibold text-slate-700">
                                  {notice.acknowledgedCount || 0}/{notice.totalEmployees || 0}
                                </span>

                                <div className="h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                                  <div
                                    className="h-full bg-green-500"
                                    style={{
                                      width: `${
                                        notice.totalEmployees
                                          ? Math.round(((notice.acknowledgedCount || 0) / notice.totalEmployees) * 100)
                                          : 0
                                      }%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="px-6 py-5 text-sm text-slate-600 whitespace-nowrap">
                            {notice.expiresAt
                              ? new Date(notice.expiresAt).toLocaleDateString()
                              : "No expiry"}
                          </td>

                          <td className="px-6 py-5">
                            <div className="flex items-center gap-3">

                              <button
                                onClick={() => setViewingNotice(notice)}
                                title="View Read / Acknowledgements"
                                className="text-slate-600 hover:bg-slate-100 p-2 rounded-lg"
                              >
                                <Eye size={18} />
                              </button>

                              <button
                                onClick={() => handleEdit(notice)}
                                title="Edit Notice"
                                className="text-blue-600 hover:bg-blue-50 p-2 rounded-lg"
                              >
                                <Pencil size={18} />
                              </button>

                              <button
                                onClick={() => handleDelete(notice._id)}
                                title="Delete Notice"
                                className="text-red-600 hover:bg-red-50 p-2 rounded-lg"
                              >
                                <Trash2 size={18} />
                              </button>

                            </div>
                          </td>

                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" className="text-center py-12 text-slate-500">
                          No notices found.
                        </td>
                      </tr>
                    )}

                  </tbody>
                </table>

              </div>
            )}

          </div>

        </div>

      </main>

      {/* Create / Edit Modal */}
      {showForm && (
        <NoticeForm
          onClose={() => {
            if (!saving) {
              setShowForm(false);
              setEditingNotice(null);
            }
          }}
          onSubmit={handleSubmit}
          editingNotice={editingNotice}
          saving={saving}
        />
      )}

      {/* Read / Acknowledgement details */}
      {viewingNotice && (
        <NoticeDetailsModal
          key={viewingNotice._id}
          noticeId={viewingNotice._id}
          refreshKey={refreshKey}
          onClose={() => setViewingNotice(null)}
        />
      )}

    </div>
  );
}

export default ManageNotices;