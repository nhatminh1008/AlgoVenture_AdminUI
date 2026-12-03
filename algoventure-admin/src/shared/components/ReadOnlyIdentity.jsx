import { Copy } from "lucide-react";
import { useText } from "../../preferences/preferencesContext";
import { useActionToast } from "./useActionToast";

export default function ReadOnlyIdentity({ label, value, showNote = true }) {
  const text = useText();
  const toast = useActionToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast(text("Đã sao chép.", "Copied."));
    } catch {
      toast(text("Chưa thể sao chép. Bạn có thể chọn và sao chép nội dung bên dưới.", "Unable to copy. Select and copy the value below."), true);
    }
  }
  return <div data-view-only="true">
    <span className="field-label">{label}</span>
    <div className="flex items-center gap-2">
      <p className="field min-w-0 flex-1 break-all select-text">{value || text("Chưa có tên đăng nhập", "No username set")}</p>
      <button type="button" className="btn-secondary" disabled={!value} onClick={copy}
        aria-label={text(`Sao chép ${label}`, `Copy ${label}`)}><Copy size={17} aria-hidden="true" /></button>
    </div>
    {showNote && <p className="mt-1 text-sm text-slate-600">{text("Không thể thay đổi sau khi tạo tài khoản.", "Cannot be changed after account creation.")}</p>}
  </div>;
}
