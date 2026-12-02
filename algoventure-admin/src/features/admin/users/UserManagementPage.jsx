import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useState } from "react";
import { Link } from "react-router-dom";
import { changeUserRole, createUser, deactivateUser, listUsers, saveMyProfile } from "./userService";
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
  const [deactivation, setDeactivation] = useState(null);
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
  async function deactivate() {
    if (isSaving || !deactivation) return;
    const account = deactivation;
    setIsSaving(true);
    try {
      await deactivateUser(account.id);
      setDeactivation(null);
      await state.refresh();
      toast(text("Đã vô hiệu hóa tài khoản. Dữ liệu và lịch sử học tập được giữ lại.",
        "Account deactivated. Learning data and history are retained."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setIsSaving(false);
    }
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
      {deactivation && <AdminConfirmDialog title={text("Vô hiệu hóa tài khoản", "Deactivate account")}
        confirmLabel={text("Vô hiệu hóa", "Deactivate")} busy={isSaving} onConfirm={deactivate}
        onClose={() => { if (!isSaving) setDeactivation(null); }}>
        <p className="font-semibold break-all">{deactivation.name} · {deactivation.email}</p>
        <p>{text("Người dùng sẽ bị đăng xuất và không thể đăng nhập. Dữ liệu, điểm và lịch sử học tập được giữ nguyên.",
          "The user will be signed out and unable to sign in. Learning data, scores and history will be retained.")}</p>
      </AdminConfirmDialog>}
      <UserList
        rows={rows}
        currentUserId={user.id}
        query={query}
        role={role}
        onQueryChange={setQuery}
        onRoleChange={setRole}
        isSaving={isSaving}
        onDeactivate={setDeactivation}
        onOpen={(account) => {
          setForm({ ...account });
        }}
      />
    </div>
  );
}
