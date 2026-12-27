import { useId, useState } from "react";
import { vietnamTimeZone } from "../../../shared/timeZone.js";
import { Eye, EyeOff } from "lucide-react";
import { useLocale, useText } from "../../../preferences/preferencesContext";
import ReadOnlyIdentity from "../../../shared/components/ReadOnlyIdentity";
import AdminDetailsDialog from "../AdminDetailsDialog";
import { roleLabels, statusLabels } from "../recordLabels.js";

export default function UserForm({ form, dependencies, viewing, editableRoles, roleChanged, isSaving, onSubmit, onFieldChange, onCancel }) {
  const text = useText();
  const locale = useLocale();
  const formId = useId();
  const passwordId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const title = viewing ? text("Thông tin tài khoản", "Account details") : text("Tạo tài khoản");
  const creating = !form.id;
  const fieldsDisabled = viewing || isSaving;
  const saveLabel = viewing ? text("Lưu vai trò", "Save role") : text("Lưu tài khoản");
  const roleOptions = creating ? ["admin", "instructor", "learner"] : editableRoles;
  const joined = form.joined && new Date(form.joined).toLocaleDateString(locale, { timeZone: vietnamTimeZone });

  function handleSubmit(event) {
    event.preventDefault();
    if (isSaving || confirming) return;
    if (creating) {
      setShowPassword(false);
      setConfirming(true);
    } else {
      onSubmit();
    }
  }

  async function confirmCreation() {
    try {
      await onSubmit();
    } finally {
      setConfirming(false);
    }
  }

  const actions = (
    <div className="admin-form-actions flex gap-3">
      {(!viewing || roleOptions.length > 0) && (
        <button type="submit" form={formId} className="btn-primary" disabled={isSaving || (viewing && !roleChanged)}>
          {isSaving ? text("Đang lưu…") : saveLabel}
        </button>
      )}
      <button type="button" className="btn-secondary" disabled={isSaving} onClick={onCancel}>
        {text("Hủy")}
      </button>
    </div>
  );
  const fields = (
    <form id={formId} onSubmit={handleSubmit} className={creating ? "admin-form panel mb-6 space-y-4 p-6" : "admin-form space-y-4"}>
      {creating && <h2 className="text-lg font-bold">{title}</h2>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label data-view-only={viewing || undefined}>
          <span className="field-label">{text("Họ tên")}{creating && <span aria-hidden="true"> *</span>}</span>
          <input
            className="field"
            disabled={fieldsDisabled}
            required
            maxLength={100}
            value={form.name}
            onChange={(e) => onFieldChange("name", e.target.value)}
          />
        </label>
        {creating ? <label>
          <span className="field-label">{text("Email")}<span aria-hidden="true"> *</span></span>
          <input
            className="field"
            required
            type="email"
            maxLength={254}
            value={form.email}
            onChange={(e) => onFieldChange("email", e.target.value)}
          />
        </label> : <ReadOnlyIdentity label={text("Email")} value={form.email} showNote={!viewing} />}
        {creating ? <label>
          <span className="field-label">{text("Tên đăng nhập (không bắt buộc)", "Username (optional)")}</span>
          <input className="field" autoComplete="off" minLength={3} maxLength={30}
            pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{2,29}" value={form.username ?? ""}
            onChange={(event) => onFieldChange("username", event.target.value)}
            aria-describedby="create-username-note" />
          <small id="create-username-note">{text("3–30 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.",
            "3–30 characters: letters, numbers, dots, underscores or hyphens.")}</small>
        </label> : <ReadOnlyIdentity label={text("Tên đăng nhập", "Username")} value={form.username} showNote={!viewing} />}
        {creating && (
          <div>
            <label htmlFor={passwordId} className="field-label">
              {text("Mật khẩu (10–72 ký tự)")}<span aria-hidden="true"> *</span>
            </label>
            <div className="relative">
              <input
                id={passwordId}
                className="field pr-12 [&::-ms-reveal]:hidden"
                required
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={10}
                maxLength={72}
                value={form.password}
                onChange={(e) => onFieldChange("password", e.target.value)}
              />
              <PasswordVisibilityButton
                className="absolute inset-y-0 right-0"
                passwordId={passwordId}
                visible={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              />
            </div>
          </div>
        )}
        {roleOptions.length > 0 && (
            <label>
              <span id="user-role-label" className="field-label">{text("Vai trò")}{creating && <span aria-hidden="true"> *</span>}</span>
              <select
                className="field"
                required
                disabled={isSaving}
                value={form.role}
                aria-labelledby="user-role-label"
                onChange={(e) => onFieldChange("role", e.target.value)}
              >
                {roleOptions.map((v) => (
                  <option key={v} value={v}>{text(roleLabels[v])}</option>
                ))}
              </select>
            </label>
        )}
        {viewing && roleOptions.length === 0 && (
          <div className="text-slate-600">
            <span className="field-label">{text("Vai trò")}</span>{text(roleLabels[form.role] ?? form.role)}
          </div>
        )}
        {viewing && (
          <div className="text-slate-600">
            <span className="field-label">{text("Trạng thái")}</span>
            <span className="inline-flex items-center gap-2">
              {form.status === "Active" && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-green-500" />}
              {text(statusLabels[form.status])}
            </span>
          </div>
        )}
      </div>
      {dependencies?.loading && <p role="status">{text("Đang kiểm tra lớp học…", "Checking classes…")}</p>}
      {dependencies?.error && <p role="alert">{text("Chưa kiểm tra được lớp học.", "Unable to check classes.")}{" "}
        <button type="button" className="underline" onClick={dependencies.refresh}>{text("Thử lại")}</button></p>}
      {dependencies?.data.length > 0 && <section className="rounded-lg border border-portal-line p-3 text-sm">
        <h3 className="font-semibold">{text("Chưa thể đổi vai trò", "Role change unavailable")}</h3>
        <p>{form.role === "instructor"
          ? text("Tài khoản đang đứng tên các lớp dưới đây. Lưu trữ vẫn giữ nguyên giảng viên. Quản trị viên không có quyền bàn giao lớp.",
            "This instructor still owns these classes. Archiving retains ownership. Administrators cannot transfer classes.")
          : text("Học viên cần tự rời các lớp dưới đây. Với lớp đã lưu trữ, cần khôi phục lớp trước khi học viên có thể rời.",
            "The learner must leave these classes first. Archived classes must be restored before the learner can leave.")}</p>
        <ul className="mt-2 list-disc pl-5">{dependencies.data.map((row) => <li key={row.id}>
          {row.name}{row.archivedAt && " · " + text("Đã lưu trữ", "Archived")}
        </li>)}</ul>
        <button type="button" className="mt-2 underline" disabled={dependencies.loading} onClick={dependencies.refresh}>
          {text("Kiểm tra lại", "Check again")}</button>
      </section>}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-slate-700">{text("Thông tin bổ sung (không bắt buộc)")}</legend>
        <label data-view-only={viewing || undefined}>
          <span className="field-label">{text("Ngày sinh")}</span>
          <input
            className="field"
            disabled={fieldsDisabled}
            type="date"
            autoComplete="bday"
            value={form.dateOfBirth ?? ""}
            onChange={(e) => onFieldChange("dateOfBirth", e.target.value)}
          />
        </label>
        <label data-view-only={viewing || undefined}>
          <span className="field-label">{text("Số điện thoại")}</span>
          <input
            className="field"
            disabled={fieldsDisabled}
            type="tel"
            autoComplete="tel"
            maxLength={20}
            value={form.phone ?? ""}
            onChange={(e) => onFieldChange("phone", e.target.value)}
          />
        </label>
        <label className="sm:col-span-2" data-view-only={viewing || undefined}>
          <span className="field-label">{text("Địa chỉ")}</span>
          <input
            className="field"
            disabled={fieldsDisabled}
            autoComplete="street-address"
            maxLength={255}
            value={form.address ?? ""}
            onChange={(e) => onFieldChange("address", e.target.value)}
          />
        </label>
      </fieldset>
      {joined && (
        <p className="text-sm text-slate-600">
          {text("Ngày tham gia ")} <time dateTime={form.joined}>{joined}</time>
        </p>
      )}
      {creating && actions}
    </form>
  );
  if (creating) {
    const accountDetails = [
      [text("Họ tên"), form.name.trim()],
      [text("Email"), form.email.trim()],
      [text("Tên đăng nhập", "Username"), form.username?.trim()],
      [text("Vai trò"), text(roleLabels[form.role])],
      [text("Mật khẩu"), form.password && <ConfirmationPassword key="password" password={form.password} isSaving={isSaving} />],
    ];
    const profileDetails = [
      [text("Ngày sinh"), form.dateOfBirth && new Date(form.dateOfBirth + "T00:00:00").toLocaleDateString(locale)],
      [text("Số điện thoại"), form.phone?.trim()],
      [text("Địa chỉ"), form.address?.trim()],
    ];

    return (
      <>
        {fields}
        {confirming && (
          <AdminDetailsDialog
            className="max-w-xl"
            title={text("Xác nhận thông tin tài khoản", "Confirm account details")}
            onClose={() => setConfirming(false)}
            closeDisabled={isSaving}
            footer={
              <div className="admin-form-actions flex justify-end gap-3">
                <button type="button" className="btn-secondary" disabled={isSaving} onClick={() => setConfirming(false)}>
                  {text("Quay lại")}
                </button>
                <button type="button" className="btn-primary" disabled={isSaving} onClick={confirmCreation}>
                  {isSaving ? text("Đang lưu…") : text("Tạo tài khoản")}
                </button>
              </div>
            }
          >
            <AccountConfirmationRows details={accountDetails} />
            <div>
              <h3 className="mb-2 text-sm font-semibold">
                {text("Thông tin bổ sung (không bắt buộc)")}
              </h3>
              <AccountConfirmationRows details={profileDetails} />
            </div>
          </AdminDetailsDialog>
        )}
      </>
    );
  }

  return (
    <AdminDetailsDialog title={title} onClose={onCancel} closeDisabled={isSaving} footer={actions}>
      {fields}
    </AdminDetailsDialog>
  );
}

function AccountConfirmationRows({ details }) {
  return (
    <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
      {details.map(([label, value]) => (
        <div key={label} className="grid min-h-11 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 px-3 py-2 sm:px-4">
          <dt className="wrap-anywhere text-sm font-medium text-slate-600">{label}</dt>
          <dd className="wrap-anywhere font-medium">{value || <span className="text-slate-600">-</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function ConfirmationPassword({ password, isSaving }) {
  const passwordId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const visible = showPassword && !isSaving;

  return (
    <div className="-my-2 flex items-center justify-between gap-2">
      <span id={passwordId} className="min-w-0 whitespace-pre-wrap">{visible ? password : "••••••••"}</span>
      <PasswordVisibilityButton
        className="h-11 hover:bg-[var(--portal-surface)]"
        passwordId={passwordId}
        visible={visible}
        disabled={isSaving}
        onClick={() => setShowPassword((wasVisible) => !wasVisible)}
      />
    </div>
  );
}

function PasswordVisibilityButton({ className, passwordId, visible, disabled, onClick }) {
  const text = useText();

  return (
    <button
      type="button"
      className={`grid w-11 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:text-[var(--portal-ink)] focus-visible:outline-offset-[-2px] ${className}`}
      aria-label={visible ? text("Ẩn mật khẩu") : text("Hiện mật khẩu")}
      aria-controls={passwordId}
      disabled={disabled}
      onClick={onClick}
    >
      {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
    </button>
  );
}
