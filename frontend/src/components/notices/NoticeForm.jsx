import { useEffect, useState } from "react";
import { X } from "lucide-react";
import API from "../../api/axios";

function NoticeForm({
  onClose,
  onSubmit,
  editingNotice,
  saving = false,
}) {
  const [formData, setFormData] = useState(() => ({
    title: editingNotice?.title || "",
    description: editingNotice?.description || "",
    priority: editingNotice?.priority || "Normal",
    targetDepartment:
      editingNotice?.targetDepartment || "All Employees",
    // Show saved expiry as local date (YYYY-MM-DD)
    expiresAt: editingNotice?.expiresAt
      ? new Date(editingNotice.expiresAt).toLocaleDateString("en-CA")
      : "",
  }));

  const [departments, setDepartments] = useState([]);

  // Same department list as Register page (from backend)
  useEffect(() => {
    API.get("/auth/departments")
      .then(response => setDepartments(response.data.departments || []))
      .catch(() => {});
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    await onSubmit(formData);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">

      <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl">

        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b">

          <div>
            <h2 className="text-xl font-bold text-slate-800">
              {editingNotice ? "Edit Notice" : "Create New Notice"}
            </h2>

            <p className="text-sm text-slate-500 mt-1">
              Fill in the notice information below.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-slate-500 hover:text-red-500 transition disabled:opacity-50"
          >
            <X size={22} />
          </button>

        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Notice Title
            </label>

            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleChange}
              placeholder="Enter notice title"
              required
              maxLength={150}
              disabled={saving}
              className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Description
            </label>

            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Write notice description..."
              rows={4}
              required
              disabled={saving}
              className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Priority and Department */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Priority
              </label>

              <select
                name="priority"
                value={formData.priority}
                onChange={handleChange}
                disabled={saving}
                className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Normal">Normal</option>
                <option value="Important">Important</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Target Department
              </label>

              <select
                name="targetDepartment"
                value={formData.targetDepartment}
                onChange={handleChange}
                disabled={saving}
                className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="All Employees">All Employees</option>

                {departments.map(department => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* Expiry Date */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Expiry Date
            </label>

            <input
              type="date"
              name="expiresAt"
              value={formData.expiresAt}
              onChange={handleChange}
              min={new Date().toLocaleDateString("en-CA")}
              disabled={saving}
              className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t">

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-5 py-2.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-100 transition"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingNotice
                ? "Update Notice"
                : "Publish Notice"}
            </button>

          </div>

        </form>

      </div>

    </div>
  );
}

export default NoticeForm;