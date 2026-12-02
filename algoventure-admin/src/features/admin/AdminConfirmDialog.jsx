import AdminDetailsDialog from "./AdminDetailsDialog";
import { useText } from "../../preferences/preferencesContext";

export default function AdminConfirmDialog({ title, children, confirmLabel, busy, onConfirm, onClose }) {
  const text = useText();
  return <AdminDetailsDialog title={title} onClose={onClose} closeDisabled={busy}
    footer={<div className="flex w-full flex-wrap justify-end gap-3"><button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{text("Hủy", "Cancel")}</button>
      <button type="button" className="btn-primary" disabled={busy} onClick={onConfirm}>
        {busy ? text("Đang xử lý…", "Processing…") : confirmLabel}</button></div>}>
    <div role="status" aria-busy={busy}>{children}</div>
  </AdminDetailsDialog>;
}
