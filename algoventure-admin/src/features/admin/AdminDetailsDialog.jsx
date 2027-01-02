import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { useText } from "../../preferences/preferencesContext";
import "./AdminDetailsDialog.css";

function outsideDialog(event) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

export default function AdminDetailsDialog({
  title, onClose, closeDisabled = false, closeOnBackdrop = false, className = "", headerStart, footer, children,
}) {
  const text = useText();
  const titleId = useId();
  const dialogRef = useRef(null);
  const pressedOutside = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} className={`admin-details-dialog panel ${className}`}
      onPointerDown={event => { pressedOutside.current = closeOnBackdrop && outsideDialog(event); }}
      onClick={event => {
        if (pressedOutside.current && !closeDisabled && outsideDialog(event)) event.currentTarget.close();
        pressedOutside.current = false;
      }}
      onCancel={(event) => { if (closeDisabled) event.preventDefault(); }}
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
      <header className="admin-details-dialog-header">
        {headerStart}
        <h2 id={titleId} className="text-lg font-bold">{title}</h2>
        <button type="button" className="btn-secondary admin-details-dialog-close"
          aria-label={text("Đóng", "Close")} disabled={closeDisabled} onClick={() => dialogRef.current.close()}>
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      <div className="admin-details-dialog-body space-y-6">{children}</div>
      {footer && <footer className="admin-details-dialog-footer">{footer}</footer>}
    </dialog>
  );
}
