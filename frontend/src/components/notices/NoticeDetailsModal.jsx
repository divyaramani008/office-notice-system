import { useEffect, useState } from "react";
import { X } from "lucide-react";
import API from "../../api/axios";

// Admin popup: who read / acknowledged a notice and who is still pending.
// refreshKey changes on every live read/acknowledge → data reloads.
function NoticeDetailsModal({ noticeId, refreshKey, onClose }) {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");

  useEffect(() => {
    let ignore = false;

    API.get(`/responses/${noticeId}/responses`)
      .then(response => {
        if (!ignore) {
          setDetails(response.data);
          setError("");
        }
      })
      .catch(err => {
        if (!ignore) {
          setError(
            err.response?.data?.message ||
            "Unable to load notice details"
          );
        }
      });

    return () => {
      ignore = true;
    };
  }, [noticeId, refreshKey]);

  const requiresAck = details?.requiresAcknowledgement;
  const total = details?.totalEmployees || 0;

  // Progress = acknowledged (Important/Urgent) or read (Normal)
  const doneCount = requiresAck
    ? details?.acknowledgedCount || 0
    : details?.readCount || 0;

  const percent = total ? Math.round((doneCount / total) * 100) : 0;

  const doneLabel = requiresAck ? "Acknowledged" : "Read";
  const pendingLabel = requiresAck ? "Pending" : "Not Read";

  const employees = details?.employees || [];

  const isDone = employee =>
    requiresAck ? employee.acknowledged : employee.isRead;

  const visibleEmployees = employees.filter(employee => {
    if (tab === "done") return isDone(employee);
    if (tab === "pending") return !isDone(employee);
    return true;
  });

  const tabs = [
    { key: "all", label: `All (${employees.length})` },
    { key: "done", label: `${doneLabel} (${doneCount})` },
    { key: "pending", label: `${pendingLabel} (${total - doneCount})` },
  ];

  const formatTime = value =>
    value ? new Date(value).toLocaleString() : "";

  // Status text for one employee
  const getStatus = employee => {
    if (employee.acknowledged) {
      return {
        text: `Acknowledged · ${formatTime(employee.acknowledgedAt)}`,
        style: "bg-green-100 text-green-700",
      };
    }

    if (employee.isRead) {
      return {
        text: requiresAck
          ? `Read, not acknowledged · ${formatTime(employee.readAt)}`
          : `Read · ${formatTime(employee.readAt)}`,
        style: requiresAck
          ? "bg-orange-100 text-orange-700"
          : "bg-green-100 text-green-700",
      };
    }

    return {
      text: "Not read yet",
      style: "bg-slate-100 text-slate-600",
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">

      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl max-h-[90vh] flex flex-col">

        {/* Header */}
        <div className="flex justify-between items-start p-6 border-b">

          <div>
            <h2 className="text-xl font-bold text-slate-800">
              {details?.notice?.title || "Notice Details"}
            </h2>

            {details?.notice && (
              <p className="text-sm text-slate-500 mt-1">
                {details.notice.priority} · {details.notice.targetDepartment}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-red-500 transition"
          >
            <X size={22} />
          </button>

        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto">

          {error && (
            <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4 text-sm">
              {error}
            </div>
          )}

          {!details && !error && (
            <p className="text-blue-600 font-semibold">
              Loading details...
            </p>
          )}

          {details && (
            <>
              {/* Counts */}
              <div className="grid grid-cols-3 gap-4 mb-6">

                {[
                  ["Employees", total],
                  ["Read", `${details.readCount}/${total}`],
                  [
                    "Acknowledged",
                    requiresAck
                      ? `${details.acknowledgedCount}/${total}`
                      : "Not required",
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="bg-slate-50 rounded-xl p-4"
                  >
                    <p className="text-xs text-slate-500">
                      {label}
                    </p>

                    <p className="text-lg font-bold text-slate-800 mt-1">
                      {value}
                    </p>
                  </div>
                ))}

              </div>

              {/* Progress */}
              <div className="mb-6">

                <div className="flex justify-between text-sm mb-2">
                  <span className="font-medium text-slate-700">
                    {doneCount}/{total} employees {doneLabel.toLowerCase()}
                  </span>

                  <span className="text-slate-500">
                    {percent}%
                  </span>
                </div>

                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>

              </div>

              {/* Tabs */}
              <div className="flex gap-2 mb-4">

                {tabs.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                      tab === item.key
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

              </div>

              {/* Employee list */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">

                {visibleEmployees.length === 0 ? (

                  <p className="text-center text-sm text-slate-500 py-8">
                    No employees in this list.
                  </p>

                ) : (

                  visibleEmployees.map(employee => {
                    const status = getStatus(employee);

                    return (
                      <div
                        key={employee._id}
                        className="flex justify-between items-center gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {employee.name}
                          </p>

                          <p className="text-xs text-slate-500">
                            {employee.department} · {employee.email}
                          </p>
                        </div>

                        <span className={`px-3 py-1 rounded-full text-xs font-medium text-right ${status.style}`}>
                          {status.text}
                        </span>
                      </div>
                    );
                  })

                )}

              </div>
            </>
          )}

        </div>

      </div>

    </div>
  );
}

export default NoticeDetailsModal;