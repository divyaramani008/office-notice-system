import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import API from "../../api/axios";
import socket from "../../api/socket";

import {
  Bell,
  LayoutDashboard,
  CheckCircle,
  LogOut,
  Search,
  AlertCircle,
  CalendarDays,
  Check,
  User,
  RefreshCw
} from "lucide-react";

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [notices, setNotices] = useState([]);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveNotice, setLiveNotice] = useState(null);

  const department = user?.department;

  // Fetch employee notices
  const fetchNotices = async () => {
    try {
      setError("");

      const response = await API.get("/responses/notices");

      if (response.data.success) {
        setNotices(response.data.notices || []);
        setUnreadCount(response.data.unreadCount || 0);
      } else {
        setError("Unable to fetch notices");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load employee notices"
      );
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch
  useEffect(() => {
  const controller = new AbortController();

  const loadNotices = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await API.get("/responses/notices", {
        signal: controller.signal,
      });

      setNotices(response.data.notices || []);
      setUnreadCount(response.data.unreadCount || 0);
    } catch (err) {
      if (err.name !== "CanceledError") {
        setError(
          err.response?.data?.message ||
          "Unable to load notices"
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  loadNotices();

  return () => controller.abort();
}, []);

  // Real-time updates (Socket.IO)
  useEffect(() => {
    // Notice is for my department and not expired?
    const isForMe = (notice) =>
      (notice.targetDepartment === "All Employees" ||
        notice.targetDepartment === department) &&
      (!notice.expiresAt || new Date(notice.expiresAt) > new Date());

    const freshStatus = {
      isRead: false,
      acknowledged: false,
      readAt: null,
      acknowledgedAt: null
    };

    // Admin published a new notice
    const handleNewNotice = (notice) => {
      if (!isForMe(notice)) return;

      setNotices(previous =>
        previous.some(item => item._id === notice._id)
          ? previous
          : [{ ...notice, ...freshStatus }, ...previous]
      );

      setLiveNotice(notice);
    };

    // Admin edited a notice (it may have moved to / away from my department)
    const handleNoticeUpdated = (notice) => {
      setNotices(previous => {
        if (!isForMe(notice)) {
          return previous.filter(item => item._id !== notice._id);
        }

        const existing = previous.find(item => item._id === notice._id);

        if (!existing) {
          return [{ ...notice, ...freshStatus }, ...previous];
        }

        return previous.map(item =>
          item._id === notice._id
            ? {
                ...notice,
                isRead: item.isRead,
                acknowledged: item.acknowledged,
                readAt: item.readAt,
                acknowledgedAt: item.acknowledgedAt
              }
            : item
        );
      });
    };

    // Admin deleted a notice
    const handleNoticeDeleted = ({ noticeId }) => {
      setNotices(previous =>
        previous.filter(item => item._id !== String(noticeId))
      );
    };

    // Server sends my latest unread count
    const handleUnreadCount = ({ unreadCount }) => {
      setUnreadCount(unreadCount);
    };

    // Reconnected (e.g. server restarted) → reload active notices
    const handleReconnect = () => {
      API.get("/responses/notices")
        .then(response => {
          setNotices(response.data.notices || []);
          setUnreadCount(response.data.unreadCount || 0);
        })
        .catch(() => {});
    };

    socket.on("new_notice", handleNewNotice);
    socket.on("notice_updated", handleNoticeUpdated);
    socket.on("notice_deleted", handleNoticeDeleted);
    socket.on("unread_count_updated", handleUnreadCount);
    socket.io.on("reconnect", handleReconnect);

    return () => {
      socket.off("new_notice", handleNewNotice);
      socket.off("notice_updated", handleNoticeUpdated);
      socket.off("notice_deleted", handleNoticeDeleted);
      socket.off("unread_count_updated", handleUnreadCount);
      socket.io.off("reconnect", handleReconnect);
    };
  }, [department]);

  // Logout
  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Mark as read
  const handleMarkRead = async (id) => {
    try {
      setActionLoading(id);

      const response = await API.put(`/responses/${id}/read`);

      setUnreadCount(response.data.unreadCount);

      setNotices(previous =>
        previous.map(notice =>
          notice._id === id
            ? { ...notice, isRead: true }
            : notice
        )
      );

    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to mark notice as read"
      );
    } finally {
      setActionLoading("");
    }
  };

  // Acknowledge notice
  const handleAcknowledge = async (id) => {
    try {
      setActionLoading(id);

      const response = await API.put(`/responses/${id}/acknowledge`);

      setUnreadCount(response.data.unreadCount);

      setNotices(previous =>
        previous.map(notice =>
          notice._id === id
            ? {
                ...notice,
                isRead: true,
                acknowledged: true
              }
            : notice
        )
      );

    } catch (err) {
      alert(
        err.response?.data?.message ||
        "Unable to acknowledge notice"
      );
    } finally {
      setActionLoading("");
    }
  };

  // Statistics (unreadCount comes from server + Socket.IO)
  const acknowledgedCount = notices.filter(
    notice => notice.acknowledged
  ).length;

  // Search and priority filter
  const filteredNotices = notices.filter(notice => {
    const matchesSearch =
      notice.title?.toLowerCase().includes(search.toLowerCase()) ||
      notice.description?.toLowerCase().includes(search.toLowerCase());

    const matchesPriority =
      priorityFilter === "All" ||
      notice.priority === priorityFilter;

    return matchesSearch && matchesPriority;
  });

  // Priority styling
  const getPriorityStyle = priority => {
    if (priority === "Urgent") {
      return "bg-red-100 text-red-700";
    }

    if (priority === "Important") {
      return "bg-orange-100 text-orange-700";
    }

    return "bg-green-100 text-green-700";
  };

  // Loading screen
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <RefreshCw className="animate-spin mx-auto text-blue-600" size={35} />
          <p className="mt-3 text-slate-600 font-medium">
            Loading Employee Dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-100">

      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white hidden lg:flex flex-col">

        <div className="p-6 border-b border-slate-700">
          <h1 className="text-2xl font-bold">
            OfficeNotice
          </h1>

          <p className="text-xs text-slate-400 mt-1">
            Employee Portal
          </p>
        </div>

        <nav className="flex-1 p-4 space-y-2">

          <button
            onClick={() => navigate("/employee/dashboard")}
            className="w-full flex items-center gap-3 p-3 rounded-lg bg-blue-600"
          >
            <LayoutDashboard size={19} />
            Dashboard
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
              Employee Dashboard
            </h1>

            <p className="text-sm text-slate-500 mt-1">
              Stay updated with office announcements.
            </p>
          </div>

          <div className="flex items-center gap-4">

            <div className="relative">
              <Bell size={23} className="text-slate-600" />

              {unreadCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>

            <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold">
              {user?.name?.charAt(0)?.toUpperCase() || "E"}
            </div>

          </div>
        </header>

        <div className="p-6 md:p-8">

          {/* Welcome */}
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-slate-800">
              Welcome, {user?.name || "Employee"}!
            </h2>

            <p className="text-slate-500 mt-1">
              Here are your latest office announcements.
            </p>
          </div>

          {/* Live new-notice alert (Socket.IO) */}
          {liveNotice && (
            <div
              className={`p-4 rounded-lg mb-6 flex justify-between items-center gap-3 ${
                liveNotice.priority === "Urgent"
                  ? "bg-red-600 text-white"
                  : "bg-blue-50 text-blue-800 border border-blue-200"
              }`}
            >
              <p className="text-sm font-semibold">
                🔔 New {liveNotice.priority} notice: {liveNotice.title}
              </p>

              <button
                onClick={() => setLiveNotice(null)}
                className="text-sm font-semibold underline"
              >
                Close
              </button>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-6 flex justify-between items-center gap-3">
              <p>{error}</p>

              <button
                onClick={fetchNotices}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Employee Profile */}
          <div className="bg-blue-600 rounded-xl p-6 text-white mb-7 flex items-center gap-4">

            <div className="bg-white/20 p-4 rounded-full">
              <User size={30} />
            </div>

            <div>
              <h3 className="text-lg font-bold">
                {user?.name || "Employee"}
              </h3>

              <p className="text-blue-100 text-sm">
                {user?.email}
              </p>

              <p className="text-blue-100 text-sm mt-1">
                Department: {user?.department || "Not assigned"}
              </p>
            </div>

          </div>

          {/* Statistics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <p className="text-sm text-slate-500">
                Total Notices
              </p>

              <h2 className="text-3xl font-bold mt-2">
                {notices.length}
              </h2>

              <Bell className="text-blue-600 mt-3" />
            </div>

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <p className="text-sm text-slate-500">
                Unread Notices
              </p>

              <h2 className="text-3xl font-bold text-orange-600 mt-2">
                {unreadCount}
              </h2>

              <AlertCircle className="text-orange-600 mt-3" />
            </div>

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <p className="text-sm text-slate-500">
                Acknowledged
              </p>

              <h2 className="text-3xl font-bold text-green-600 mt-2">
                {acknowledgedCount}
              </h2>

              <CheckCircle className="text-green-600 mt-3" />
            </div>

          </div>

          {/* Notices */}
          <div className="bg-white rounded-xl border border-slate-200">

            <div className="p-6 border-b">
              <h2 className="text-xl font-bold text-slate-800">
                Latest Notices
              </h2>

              <p className="text-sm text-slate-500 mt-1">
                Notices published for your department.
              </p>
            </div>

            {/* Search */}
            <div className="p-5 flex flex-col sm:flex-row gap-4">

              <div className="relative flex-1">
                <Search
                  className="absolute left-3 top-3 text-slate-400"
                  size={18}
                />

                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search notices..."
                  className="w-full border rounded-lg py-2.5 pl-10 pr-4 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={priorityFilter}
                onChange={e => setPriorityFilter(e.target.value)}
                className="border rounded-lg px-4 py-2.5"
              >
                <option value="All">All Priorities</option>
                <option value="Normal">Normal</option>
                <option value="Important">Important</option>
                <option value="Urgent">Urgent</option>
              </select>

            </div>

            {/* Notice Cards */}
            <div className="p-5 space-y-5">

              {filteredNotices.length === 0 ? (

                <div className="text-center py-12">
                  <Bell size={40} className="mx-auto text-slate-300" />

                  <h3 className="font-semibold text-slate-700 mt-3">
                    No Notices Found
                  </h3>

                  <p className="text-sm text-slate-500 mt-1">
                    No notices match your search or department.
                  </p>
                </div>

              ) : (

                filteredNotices.map(notice => (

                  <div
                    key={notice._id}
                    className={`border rounded-xl p-5 ${
                      notice.priority === "Urgent"
                        ? "border-red-300 bg-red-50/50"
                        : "border-slate-200"
                    }`}
                  >

                    {/* Notice Header */}
                    <div className="flex justify-between flex-wrap gap-3">

                      <div>
                        <h3 className="font-bold text-slate-800">
                          {notice.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-500">

                          <span className="flex items-center gap-1">
                            <CalendarDays size={14} />

                            {notice.createdAt
                              ? new Date(notice.createdAt).toLocaleDateString()
                              : "Date unavailable"}
                          </span>

                          <span>
                            {notice.targetDepartment}
                          </span>

                        </div>
                      </div>

                      <div className="flex gap-2 items-start">

                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getPriorityStyle(notice.priority)}`}>
                          {notice.priority}
                        </span>

                        {!notice.isRead && (
                          <span className="px-3 py-1 rounded-full text-xs bg-blue-100 text-blue-700">
                            Unread
                          </span>
                        )}

                      </div>

                    </div>

                    {/* Description */}
                    <p className="text-sm text-slate-600 mt-4 leading-6">
                      {notice.description}
                    </p>

                    {/* Actions */}
                    <div className="flex justify-between flex-wrap gap-3 mt-5 pt-4 border-t">

                      <span className="text-xs text-slate-500 flex items-center gap-2">

                        {notice.isRead ? (
                          <>
                            <CheckCircle size={16} className="text-green-600" />
                            Read
                          </>
                        ) : (
                          <>
                            <AlertCircle size={16} />
                            Not Read Yet
                          </>
                        )}

                      </span>

                      <div className="flex flex-wrap gap-2">

                        {!notice.isRead && (
                          <button
                            disabled={actionLoading === notice._id}
                            onClick={() => handleMarkRead(notice._id)}
                            className="px-4 py-2 border border-blue-600 text-blue-600 rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            Mark as Read
                          </button>
                        )}

                        {notice.priority !== "Normal" && (

                          notice.acknowledged ? (

                            <button
                              disabled
                              className="px-4 py-2 bg-green-100 text-green-700 rounded-lg text-xs font-semibold flex items-center gap-2"
                            >
                              <Check size={15} />
                              Acknowledged
                            </button>

                          ) : (

                            <button
                              disabled={actionLoading === notice._id}
                              onClick={() => handleAcknowledge(notice._id)}
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                            >
                              Acknowledge
                            </button>

                          )

                        )}

                      </div>
                    </div>

                  </div>

                ))

              )}

            </div>
          </div>

          <div className="text-center text-sm text-slate-400 mt-8">
            Office Notice & Acknowledgement System
          </div>

        </div>
      </main>
    </div>
  );
}

export default Dashboard;