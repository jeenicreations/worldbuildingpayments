"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart2,
  Edit3,
  Power,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatDateDisplay, formatINR, todayISO } from "@/lib/format";
import type { EmployeeRecord } from "@/lib/types";

export function EmployeesManager({
  initialEmployees,
}: {
  initialEmployees: EmployeeRecord[];
}) {
  const router = useRouter();
  const [employees, setEmployees] = useState<EmployeeRecord[]>(initialEmployees);
  const [search, setSearch] = useState("");
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [employeeCode, setEmployeeCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [joiningDate, setJoiningDate] = useState(todayISO());
  const [status, setStatus] = useState<"active" | "inactive">("active");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function reloadEmployees(query = search) {
    const res = await fetch(
      `/api/employees?search=${encodeURIComponent(query)}`
    );
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.employees ?? []);
    }
    router.refresh();
  }

  function openAddModal() {
    const nextNum = employees.length + 1;
    setEmployeeCode(`WBS-${String(nextNum).padStart(3, "0")}`);
    setName("");
    setEmail("");
    setPassword("");
    setJoiningDate(todayISO());
    setStatus("active");
    setEditingId(null);
    setError(null);
    setModalMode("add");
  }

  function openEditModal(emp: EmployeeRecord) {
    setEmployeeCode(emp.employeeCode);
    setName(emp.name);
    setEmail(emp.email);
    setPassword("");
    setJoiningDate(emp.joiningDate);
    setStatus(emp.status);
    setEditingId(emp.id);
    setError(null);
    setModalMode("edit");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);

    try {
      if (modalMode === "add") {
        const res = await fetch("/api/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employeeCode,
            name,
            email,
            password,
            joiningDate,
            status,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to add employee.");
          return;
        }
        setFeedback(`Employee ${name} (${employeeCode}) created.`);
      } else if (modalMode === "edit" && editingId) {
        const res = await fetch(`/api/employees/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employeeCode,
            name,
            email,
            joiningDate,
            status,
            ...(password ? { password } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to update employee.");
          return;
        }
        setFeedback(`Employee ${name} updated.`);
      }

      setModalMode(null);
      await reloadEmployees();
    } catch {
      setError("Network error while saving employee.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(emp: EmployeeRecord) {
    setFeedback(null);
    setError(null);
    const nextStatus = emp.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not change status.");
      return;
    }
    setFeedback(
      `${emp.name} is now ${nextStatus === "active" ? "Active" : "Inactive"}.`
    );
    await reloadEmployees();
  }

  async function handleDelete(emp: EmployeeRecord) {
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/employees/${emp.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not delete employee.");
      return;
    }
    setFeedback(`Employee ${emp.name} removed.`);
    await reloadEmployees();
  }

  const visibleEmployees = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.employeeCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#E91E63]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2D2D34]">
              Employee Management
            </h1>
            <p className="text-sm text-[#5F6368]">
              Add staff accounts, update details, deactivate access, or open individual payment reports.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D81B60]"
        >
          <UserPlus className="h-4 w-4" />
          Add Employee
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {feedback}
        </div>
      )}

      {error && !modalMode && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[#FCE4EC] bg-white p-5 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8C98]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Employee ID, name, or email..."
              className="w-full rounded-xl border border-[#E5D4DC] bg-white py-2 pl-10 pr-3.5 text-sm outline-none focus:border-[#E91E63]"
            />
          </div>
          <div className="text-xs font-medium text-[#5F6368]">
            Showing {visibleEmployees.length} of {employees.length} employees
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF5F8] text-xs font-semibold uppercase tracking-wide text-[#5F6368]">
                <th className="rounded-l-xl px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name & Email</th>
                <th className="px-4 py-3">Joining Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Client Payments</th>
                <th className="px-4 py-3 text-right">Net Total</th>
                <th className="rounded-r-xl px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {visibleEmployees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#5F6368]">
                    No employees match your search.
                  </td>
                </tr>
              ) : (
                visibleEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#FFF5F8]/60">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[#E91E63]">
                      {emp.employeeCode}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#2D2D34]">{emp.name}</div>
                      <div className="text-xs text-[#5F6368]">{emp.email}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#5F6368]">
                      {formatDateDisplay(emp.joiningDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          emp.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {emp.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-[#2D2D34]">
                      {formatINR(emp.totalPayments ?? 0)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-[#E91E63]">
                      {formatINR(emp.netTotal ?? 0)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/dashboard/employees/${emp.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#FCE4EC] bg-[#FFF5F8] px-2.5 py-1.5 text-xs font-semibold text-[#E91E63] hover:bg-[#FCE4EC]"
                        >
                          <BarChart2 className="h-3.5 w-3.5" />
                          Report
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          title="Edit employee"
                          className="rounded-lg border border-[#FCE4EC] bg-white p-1.5 text-[#5F6368] hover:border-[#E91E63] hover:text-[#E91E63]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(emp)}
                          title={
                            emp.status === "active"
                              ? "Deactivate employee"
                              : "Activate employee"
                          }
                          className="rounded-lg border border-[#FCE4EC] bg-white p-1.5 text-[#5F6368] hover:border-[#E91E63] hover:text-[#E91E63]"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        {(emp.transactionCount ?? 0) === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDelete(emp)}
                            title="Delete employee"
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#FCE4EC] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#2D2D34]">
                {modalMode === "add" ? "Add New Employee" : "Edit Employee"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg p-1 text-[#5F6368] hover:bg-[#FFF5F8] hover:text-[#E91E63]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="WBS-004"
                    className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    required
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                  Employee Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@worldbuildingstaff.com"
                  className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                    {modalMode === "add"
                      ? "Account Password"
                      : "Reset Password (Optional)"}
                  </label>
                  <input
                    type="password"
                    required={modalMode === "add"}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      modalMode === "add"
                        ? "Minimum 8 characters"
                        : "Leave blank to keep current"
                    }
                    className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2D2D34]">
                    Account Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as "active" | "inactive")
                    }
                    className="w-full rounded-xl border border-[#E5D4DC] px-3 py-2 text-sm outline-none focus:border-[#E91E63]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#FCE4EC] pt-4">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-xl border border-[#FCE4EC] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#FFF5F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#E91E63] px-5 py-2 text-sm font-semibold text-white hover:bg-[#D81B60] disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : modalMode === "add"
                      ? "Create Employee"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
