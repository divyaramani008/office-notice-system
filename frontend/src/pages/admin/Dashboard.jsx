import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import API from "../../api/axios";
import socket from "../../api/socket";

function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    totalEmployees: 0,
    totalAdmins: 0,
    totalNotices: 0,
    activeNotices: 0,
    urgentNotices: 0,
    importantNotices: 0,
    totalAcknowledgements: 0,
    totalReads: 0,
  });

  const [departmentStats, setDepartmentStats] = useState([]);
  const [recentNotices, setRecentNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [liveActivity, setLiveActivity] = useState([]);

  // Fetch Dashboard Data + live updates (Socket.IO)
  useEffect(() => {
    let ignore = false;

    const fetchDashboard = async () => {
      try {
        const response = await API.get("/admin/dashboard");

        if (ignore) return;

        setStats(response.data.stats);
        setDepartmentStats(response.data.departmentStats || []);
        setRecentNotices(response.data.recentNotices || []);
        setError("");

      } catch (err) {
        if (!ignore) {
          setError(
            err.response?.data?.message ||
            "Unable to load dashboard data"
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    // Add a line to Live Activity (latest 5)
    const addActivity = (text) => {
      setLiveActivity(previous => [
        { id: `${Date.now()}-${Math.random()}`, text, time: new Date() },
        ...previous
      ].slice(0, 5));
    };

    // Employee read a notice → refresh counts
    const handleNoticeRead = (data) => {
      addActivity(`${data.userName} read "${data.noticeTitle || "a notice"}"`);
      fetchDashboard();
    };

    // Employee acknowledged a notice → refresh counts
    const handleNoticeAcknowledged = (data) => {
      addActivity(`${data.userName} acknowledged "${data.noticeTitle || "a notice"}"`);
      fetchDashboard();
    };

    fetchDashboard();

    socket.on("notice_read", handleNoticeRead);
    socket.on("notice_acknowledged", handleNoticeAcknowledged);

    return () => {
      ignore = true;
      socket.off("notice_read", handleNoticeRead);
      socket.off("notice_acknowledged", handleNoticeAcknowledged);
    };
  }, []);

  // Logout
  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Dashboard Cards
  const statCards = [
    {
      title: "Total Employees",
      value: stats.totalEmployees,
      icon: "👥",
      color: "bg-blue-100 text-blue-600",
    },
    {
      title: "Total Notices",
      value: stats.totalNotices,
      icon: "📢",
      color: "bg-purple-100 text-purple-600",
    },
    {
      title: "Active Notices",
      value: stats.activeNotices,
      icon: "📋",
      color: "bg-green-100 text-green-600",
    },
    {
      title: "Departments",
      value: departmentStats.length,
      icon: "🏢",
      color: "bg-orange-100 text-orange-600",
    },
  ];

  // Loading Screen
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-xl font-semibold text-blue-600">
          Loading Dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">

      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white hidden md:block">

        <div className="p-6 border-b border-slate-700">
          <h1 className="text-xl font-bold">
            📢 Office Notice
          </h1>

          <p className="text-gray-400 text-sm mt-1">
            Admin Panel
          </p>
        </div>

        <nav className="p-4 space-y-3">

          <button
            onClick={() => navigate("/admin/dashboard")}
            className="w-full text-left bg-blue-600 p-3 rounded-lg"
          >
            🏠 Dashboard
          </button>

          <button
            onClick={() => navigate("/admin/notices")}
            className="w-full text-left p-3 hover:bg-slate-800 rounded-lg"
          >
            📢 Manage Notices
          </button>

        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1">

        {/* Navbar */}
        <header className="bg-white shadow-sm px-6 py-4 flex justify-between items-center">

          <div>
            <h2 className="text-xl font-bold text-gray-800">
              Admin Dashboard
            </h2>

            <p className="text-sm text-gray-500">
              Welcome to Office Notice System
            </p>
          </div>

          <div className="flex items-center gap-4">

            <div className="text-right hidden sm:block">
              <p className="font-semibold text-gray-800">
                {user?.name || "Admin"}
              </p>

              <p className="text-xs text-gray-500">
                {user?.email}
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg text-sm"
            >
              Logout
            </button>

          </div>
        </header>

        {/* Dashboard Content */}
        <div className="p-6">

          <h2 className="text-2xl font-bold text-gray-800 mb-6">
            Dashboard Overview
          </h2>

          {/* Error */}
          {error && (
            <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-6">
              {error}
            </div>
          )}

          {/* Statistics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">

            {statCards.map((item) => (
              <div
                key={item.title}
                className="bg-white p-6 rounded-xl shadow-sm hover:shadow-md transition"
              >

                <div className="flex justify-between items-center">

                  <div>
                    <p className="text-gray-500 text-sm">
                      {item.title}
                    </p>

                    <h3 className="text-3xl font-bold text-gray-800 mt-2">
                      {item.value}
                    </h3>
                  </div>

                  <div className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl ${item.color}`}>
                    {item.icon}
                  </div>

                </div>
              </div>
            ))}

          </div>

          {/* Additional Statistics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mt-6">

            {[
              ["Urgent Notices", stats.urgentNotices, "text-red-600"],
              ["Important Notices", stats.importantNotices, "text-orange-600"],
              ["Total Reads", stats.totalReads, "text-blue-600"],
              ["Acknowledgements", stats.totalAcknowledgements, "text-green-600"],
            ].map(([title, value, color]) => (

              <div
                key={title}
                className="bg-white p-5 rounded-xl shadow-sm"
              >
                <p className="text-gray-500 text-sm">
                  {title}
                </p>

                <h3 className={`text-2xl font-bold mt-2 ${color}`}>
                  {value}
                </h3>
              </div>

            ))}

          </div>

          {/* Live Activity (Socket.IO) */}
          <div className="mt-8 bg-white rounded-xl shadow-sm p-6">

            <div className="flex items-center gap-2 mb-4">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />

              <h2 className="text-xl font-bold">
                Live Activity
              </h2>
            </div>

            {liveActivity.length === 0 ? (

              <p className="text-gray-500 text-sm">
                Employee reads and acknowledgements will appear here instantly.
              </p>

            ) : (

              liveActivity.map((item) => (

                <div
                  key={item.id}
                  className="flex justify-between border-b py-2 text-sm"
                >
                  <span className="text-gray-700">
                    {item.text}
                  </span>

                  <span className="text-gray-400">
                    {item.time.toLocaleTimeString()}
                  </span>
                </div>

              ))

            )}

          </div>

          {/* Department Statistics */}
          <div className="mt-8 bg-white rounded-xl shadow-sm p-6">

            <h2 className="text-xl font-bold mb-5">
              Department Statistics
            </h2>

            {departmentStats.length === 0 ? (

              <p className="text-gray-500">
                No department data available.
              </p>

            ) : (

              departmentStats.map((department) => (

                <div
                  key={department._id || "unknown"}
                  className="flex justify-between border-b py-3"
                >
                  <span className="text-gray-700">
                    {department._id || "Unassigned"}
                  </span>

                  <span className="font-bold text-blue-600">
                    {department.totalEmployees}
                  </span>

                </div>

              ))

            )}

          </div>

          {/* Recent Notices */}
          <div className="mt-8 bg-white rounded-xl shadow-sm p-6">

            <div className="flex justify-between items-center mb-5">

              <h2 className="text-xl font-bold">
                Recent Notices
              </h2>

              <button
                onClick={() => navigate("/admin/notices")}
                className="text-blue-600 hover:text-blue-800 text-sm font-semibold"
              >
                View All →
              </button>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-left">

                <thead>
                  <tr className="border-b text-gray-500 text-sm">
                    <th className="py-3">Notice Title</th>
                    <th className="py-3">Priority</th>
                    <th className="py-3">Department</th>
                    <th className="py-3">Created By</th>
                  </tr>
                </thead>

                <tbody className="text-sm">

                  {recentNotices.length === 0 ? (

                    <tr>
                      <td
                        colSpan="4"
                        className="py-5 text-center text-gray-500"
                      >
                        No notices available
                      </td>
                    </tr>

                  ) : (

                    recentNotices.map((notice) => (

                      <tr
                        key={notice._id}
                        className="border-b hover:bg-gray-50"
                      >

                        <td className="py-4 font-medium">
                          {notice.title}
                        </td>

                        <td className="py-4">

                          <span
                            className={`px-3 py-1 rounded-full ${
                              notice.priority === "Urgent"
                                ? "bg-red-100 text-red-700"
                                : notice.priority === "Important"
                                ? "bg-orange-100 text-orange-700"
                                : "bg-green-100 text-green-700"
                            }`}
                          >
                            {notice.priority}
                          </span>

                        </td>

                        <td className="py-4">
                          {notice.targetDepartment}
                        </td>

                        <td className="py-4">
                          {notice.createdBy?.name || "Admin"}
                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

              </table>

            </div>

          </div>

          {/* Quick Actions */}
          <div className="mt-8">

            <h2 className="text-xl font-bold text-gray-800 mb-5">
              Quick Actions
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              <button
                onClick={() => navigate("/admin/notices")}
                className="bg-blue-600 hover:bg-blue-700 text-white p-6 rounded-xl text-left transition"
              >
                <span className="text-3xl">➕</span>

                <h3 className="font-bold text-lg mt-3">
                  Create Notice
                </h3>

                <p className="text-sm text-blue-100 mt-1">
                  Publish a new office notice
                </p>
              </button>

              <button
                onClick={() => navigate("/admin/notices")}
                className="bg-purple-600 hover:bg-purple-700 text-white p-6 rounded-xl text-left transition"
              >
                <span className="text-3xl">✅</span>

                <h3 className="font-bold text-lg mt-3">
                  Track Acknowledgements
                </h3>

                <p className="text-sm text-purple-100 mt-1">
                  See who read / acknowledged each notice (👁 View)
                </p>
              </button>

            </div>

          </div>

        </div>
      </main>
    </div>
  );
}

export default AdminDashboard;