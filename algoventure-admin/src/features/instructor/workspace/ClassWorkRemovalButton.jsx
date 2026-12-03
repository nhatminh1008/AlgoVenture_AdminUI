import { useRef, useState } from "react";
import { Archive, Trash2 } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import { useActionToast } from "../../../shared/components/useActionToast";

export default function ClassWorkRemovalButton({ item, onRemove }) {
  const text = useText();
  const toast = useActionToast();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const draft = item.status === "Draft";
  const label = draft ? text("Xóa bản nháp", "Delete draft") : text("Lưu trữ", "Archive");
  const Icon = draft ? Trash2 : Archive;

  async function remove() {
    if (saving.current) return;
    const prompt = draft
      ? text(`Xóa bản nháp “${item.title}”?`, `Delete draft “${item.title}”?`)
      : text(
        `Lưu trữ “${item.title}”? Học viên sẽ dừng làm bài và nộp bài mới. Kết quả đã ghi được giữ lại.`,
        `Archive “${item.title}”? Learners can no longer start or submit work. Existing results are kept.`,
      );
    if (!window.confirm(prompt)) return;
    saving.current = true;
    setBusy(true);
    try {
      await onRemove(item.id);
      toast(draft ? text("Đã xóa bản nháp.", "Draft deleted.") : text("Đã lưu trữ bài.", "Work archived."));
    } catch (error) {
      toast(error.message, true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <button type="button" className="btn-row-action btn-row-action-danger" disabled={busy}
    aria-label={`${label} · ${item.title}`} onClick={remove}>
    <Icon aria-hidden="true" />
    {busy ? text("Đang lưu…") : label}
  </button>;
}
