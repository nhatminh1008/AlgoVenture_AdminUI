import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { changeUserRole, createUser, deactivateUser, reactivateUser, listUsers, setUserLocked, roleDependencies } from "./userService";
import { useAuth } from "../../../auth/useAuth";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";
import AdminConfirmDialog from "../AdminConfirmDialog";
import UserForm from "./UserForm";
import UserList from "./UserList";

const EDITABLE_ROLES = ["instructor", "learner"];

const INITIAL_USER_FORM = {
  email: "",
  username: "",
  name: "",
  password: "",
  role: "instructor",
  status: "Active",
};
export default function UserManagementPage() {
  const text = useText();
  const toast = useActionToast();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [page, setPage] = useState(0);
  const load = useCallback(() => listUsers(page, search, role), [page, search, role]);
  const state = useApiDataWithErrorToast(load, { items: [], totalPages: 0 });
  const { items, totalPages } = state.data;
  const searching = query.trim() !== search;
  useEffect(() => {
    if (!searching) return;
    const timeout = setTimeout(() => {
      setSearch(query.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(timeout);
  }, [query, searching]);
  // A role change can remove the last row of the filtered page.
  if (!state.loading && !state.error && page > 0 && page >= totalPages) {
    setPage(Math.max(0, totalPages - 1));
  }
  const [form, setForm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [accessChange, setAccessChange] = useState(null);
  const viewing = !!form?.id;
  const savedAccount = viewing ? items.find((account) => account.id === form.id) : null;
  const canEditRole = EDITABLE_ROLES.includes(savedAccount?.role);
  const roleChanged = canEditRole && EDITABLE_ROLES.includes(form.role) && form.role !== savedAccount.role;
  const targetId = canEditRole ? savedAccount.id : null;
  const loadDependencies = useCallback(() => targetId ? roleDependencies(targetId) : Promise.resolve([]), [targetId]);
  const dependencies = useApiDataWithErrorToast(loadDependencies, []);
  const blocked = canEditRole && (dependencies.loading || dependencies.error || dependencies.data.length > 0);
  async function save() {
    if (isSaving || (viewing && (!roleChanged || blocked))) return;
    setIsSaving(true);
    try {
      if (viewing) {
        await changeUserRole(form);
      } else {
        await createUser(form);
      }
      setForm((current) => (current === form ? null : current));
      await state.refresh();
      toast(text("Đã lưu tài khoản."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setIsSaving(false);
    }
  }
  async function changeAccess() {
    if (isSaving || !accessChange) return;
    const { account, reactivate } = accessChange;
    setIsSaving(true);
    try {
      const unlock = account.status === "Suspended";
      if (unlock) await setUserLocked(account, false);
      else if (reactivate) await reactivateUser(account.id);
      else await deactivateUser(account.id);
      setAccessChange(null);
      await state.refresh();
      toast(unlock ? text("Đã mở khóa tài khoản.", "Account unlocked.") : reactivate
        ? text("Đã kích hoạt lại tài khoản. Người dùng có thể đăng nhập bằng mật khẩu hiện tại; dữ liệu được giữ nguyên.",
          "Account reactivated. The user can sign in with their existing password; all saved data is retained.")
        : text("Đã vô hiệu hóa tài khoản. Dữ liệu và lịch sử học tập được giữ lại.",
          "Account deactivated. Learning data and history are retained."));
    } catch (failure) { toast(failure.message, true); }
    finally { setIsSaving(false); }
  }

  const field = (name, value) =>
    setForm((previous) => ({ ...previous, [name]: value }));
  return (
    <div className="mx-auto max-w-6xl">
      <AdminPageHeader title="User Management">
        <Link className="btn-secondary" to="/admin/analytics#admin-activity">{text("Nhật ký hoạt động")}</Link>
        <button
          className="btn-primary"
          onClick={() => {
            setForm({ ...INITIAL_USER_FORM });
          }}
        >
          {text("+ Thêm tài khoản")}
        </button>
      </AdminPageHeader>
      <ApiFeedback state={searching ? { loading: true } : state} />
      {form && (
        <UserForm
          key={form.id ?? "create"}
          form={form}
          dependencies={canEditRole ? dependencies : null}
          viewing={viewing}
          editableRoles={canEditRole && !blocked ? EDITABLE_ROLES : []}
          roleChanged={roleChanged}
          isSaving={isSaving}
          onSubmit={save}
          onFieldChange={field}
          onCancel={() => {
            setForm(null);
          }}
        />
      )}
      {accessChange && <AdminConfirmDialog
        title={accessChange.account.status === "Suspended" ? text("Mở khóa tài khoản", "Unlock account") : accessChange.reactivate ? text("Kích hoạt lại tài khoản", "Reactivate account") : text("Vô hiệu hóa tài khoản", "Deactivate account")}
        confirmLabel={accessChange.account.status === "Suspended" ? text("Mở khóa", "Unlock") : accessChange.reactivate ? text("Kích hoạt lại", "Reactivate") : text("Vô hiệu hóa", "Deactivate")}
        busy={isSaving} onConfirm={changeAccess} onClose={() => { if (!isSaving) setAccessChange(null); }}>
        <p className="font-semibold break-all">{accessChange.account.name} · {accessChange.account.email}</p>
        <p>{accessChange.reactivate
          ? text("Người dùng có thể đăng nhập lại bằng mật khẩu hiện tại. Email, tên đăng nhập, vai trò, điểm, tiến độ và thành tựu được giữ nguyên.",
            "The user can sign in again with their existing password. Email, username, role, scores, progress and achievements are retained.")
          : text("Người dùng sẽ bị đăng xuất và không thể đăng nhập. Hệ thống gửi email thông báo sau khi vô hiệu hóa thành công; dữ liệu, điểm và lịch sử học tập được giữ nguyên.",
            "The user will be signed out and unable to sign in. An email notification is sent after successful deactivation; saved data, scores and learning history are retained.")}</p>
      </AdminConfirmDialog>}
      <UserList
        rows={searching || state.loading || state.error ? null : items}
        pagination={{ page, pages: totalPages, setPage }}
        currentUserId={user.id}
        query={query}
        role={role}
        onQueryChange={setQuery}
        onRoleChange={(next) => {
          setRole(next);
          setSearch(query.trim());
          setPage(0);
        }}
        isSaving={isSaving}
        onDeactivate={(account) => setAccessChange({ account, reactivate: false })}
        onReactivate={(account) => setAccessChange({ account, reactivate: true })}
        onOpen={(account) => {
          setForm({ ...account });
        }}
      />
    </div>
  );
}
