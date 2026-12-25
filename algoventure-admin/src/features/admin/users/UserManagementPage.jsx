import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useState } from "react";
import { Link } from "react-router-dom";
import { changeUserRole, createUser, deactivateUser, reactivateUser, listUsers, saveMyProfile } from "./userService";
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
  const { user, updateSessionProfile } = useAuth();
  const state = useApiDataWithErrorToast(listUsers, []);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [form, setForm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [accessChange, setAccessChange] = useState(null);
  const isOwnProfile = form?.id === user.id;
  const viewing = !!form?.id && !isOwnProfile;
  const savedAccount = viewing ? state.data.find((account) => account.id === form.id) : null;
  const canEditRole = EDITABLE_ROLES.includes(savedAccount?.role);
  const roleChanged = canEditRole && EDITABLE_ROLES.includes(form.role) && form.role !== savedAccount.role;
  const rows = state.data.filter(
    (u) =>
      (role === "all" || u.role === role) &&
      `${u.name} ${u.email} ${u.username ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );
  async function save() {
    if (isSaving || (viewing && !roleChanged)) return;
    setIsSaving(true);
    try {
      if (isOwnProfile) {
        const updated = await saveMyProfile(form);
        if (!(await updateSessionProfile(updated))) return;
      } else if (viewing) {
        await changeUserRole(form);
      } else {
        await createUser(form);
      }
      setForm((current) => (current === form ? null : current));
      await state.refresh();
      toast(isOwnProfile ? text("Đã lưu hồ sơ cá nhân.") : text("Đã lưu tài khoản."));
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
      await (reactivate ? reactivateUser(account.id) : deactivateUser(account.id));
      setAccessChange(null);
      await state.refresh();
      toast(reactivate
        ? text("Đã kích hoạt lại. Người dùng cần đăng nhập lại và sẽ thấy thông báo trong game.",
          "Account reactivated. The user must sign in again to see the in-game notice.")
        : text("Đã vô hiệu hóa tài khoản và thu hồi các phiên đăng nhập. Tiến độ đã lưu được giữ nguyên.",
          "Account deactivated and sessions revoked. Saved progress is retained."));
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
      <ApiFeedback state={state} />
      {form && (
        <UserForm
          key={form.id ?? "create"}
          form={form}
          isOwnProfile={isOwnProfile}
          viewing={viewing}
          editableRoles={canEditRole ? EDITABLE_ROLES : []}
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
        title={accessChange.reactivate ? text("Kích hoạt lại tài khoản", "Reactivate account") : text("Vô hiệu hóa tài khoản", "Deactivate account")}
        confirmLabel={accessChange.reactivate ? text("Kích hoạt lại", "Reactivate") : text("Vô hiệu hóa", "Deactivate")}
        busy={isSaving} onConfirm={changeAccess} onClose={() => { if (!isSaving) setAccessChange(null); }}>
        <p className="font-semibold break-all">{accessChange.account.name} · {accessChange.account.email}</p>
        <p>{accessChange.reactivate
          ? text("Người dùng có thể đăng nhập lại bằng mật khẩu hiện tại. Phiên cũ vẫn hết hiệu lực. Game sẽ hiển thị thông báo sau khi đăng nhập.",
            "The user can sign in again with their existing password. Old sessions stay revoked. The game will show a notice after sign-in.")
          : text("Người dùng sẽ bị đăng xuất trên mọi thiết bị và không thể đăng nhập cho đến khi được kích hoạt lại. Tiến độ và dữ liệu đã lưu được giữ nguyên.",
            "The user will be signed out on all devices and cannot sign in until reactivated. Saved progress and data are retained.")}</p>
        <p>{text("Hệ thống sẽ xếp hàng gửi email thông báo khi trạng thái thay đổi.",
          "The system will queue a notification email when the status changes.")}</p>
      </AdminConfirmDialog>}
      <UserList
        rows={rows}
        currentUserId={user.id}
        query={query}
        role={role}
        onQueryChange={setQuery}
        onRoleChange={setRole}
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
