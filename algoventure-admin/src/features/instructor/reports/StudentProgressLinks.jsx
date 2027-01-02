import { ArrowLeft, Eye, Search } from "lucide-react";
import { useText } from "../../../preferences/preferencesContext";
import InstructorLink from "../workspace/InstructorLink";
import InstructorBackLink from "../workspace/InstructorBackLink";

const iconClass = "btn-row-action btn-row-action-icon progress-icon";

export function ProgressAction({ icon: Icon = Eye, label, context, disabled, to, ...props }) {
  const name = context ? `${label}, ${context}` : label;
  return <span className="progress-action" data-tip={label}>
    {to && !disabled
      ? <InstructorLink to={to} {...props} className={iconClass} aria-label={name}><Icon aria-hidden="true" /></InstructorLink>
      : <button type="button" {...props} className={iconClass} disabled={disabled} aria-label={name}><Icon aria-hidden="true" /></button>}
  </span>;
}

export function ProgressBackLink({ className = "" }) {
  const text = useText();
  return <InstructorBackLink plain className={`progress-back inline-flex shrink-0 ${className}`}>
    <span className={iconClass} data-tip={text("Quay lại")}>
      <ArrowLeft aria-hidden="true" /><span className="sr-only">{text("Quay lại")}</span>
    </span>
  </InstructorBackLink>;
}

export function StudentSearch({ query, onQuery }) {
  const text = useText();
  return <div className="instructor-compact-panel flex flex-wrap items-center gap-3 border-b border-slate-100 p-5">
    <label className="relative min-w-48 flex-1">
      <span className="sr-only">{text("Tìm sinh viên")}</span>
      <Search size={17} aria-hidden="true" className="absolute left-3 top-3.5 text-slate-400" />
      <input className="field pl-10" placeholder={text("Tìm tên hoặc email...")} value={query}
        onChange={(event) => onQuery(event.target.value)} />
    </label>
  </div>;
}
