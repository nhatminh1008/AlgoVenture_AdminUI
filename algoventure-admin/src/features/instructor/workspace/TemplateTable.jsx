import { useMemo } from "react";
import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { usePagination } from "../../../shared/hooks/usePagination";
import InstructorLink from "./InstructorLink";
import { useInstructorParams } from "./useInstructorParams";

export default function TemplateTable({ templates, columns, label, choosing = false, quiz = false, status }) {
  const text = useText();
  const controls = useInstructorParams("page");
  const query = controls.params.get("q") ?? "";
  const locale = quiz ? undefined : "vi";
  const search = query.trim().toLocaleLowerCase(locale);
  const filtered = useMemo(() => search
    ? templates.filter(template => template.title.toLocaleLowerCase(locale).includes(search))
    : templates, [templates, search, locale]);
  const pagination = usePagination(filtered, search, controls);
  const prompt = quiz ? text("Tìm bộ câu hỏi", "Search quizzes") : text("Tìm bộ thử thách");
  const empty = quiz ? text(search ? "Không có quiz phù hợp." : "Chưa có bộ câu hỏi")
    : text(search ? "Không tìm thấy bộ thử thách phù hợp" : "Chưa có bộ thử thách");

  return <>
    <div className={choosing ? "instructor-compact-panel flex flex-wrap items-center justify-between gap-3 p-5"
      : `instructor-compact-panel border-b p-5 ${quiz ? "border-slate-200" : "border-portal-line"}`}>
      {choosing && <h2 className="font-semibold">{label}</h2>}
      <input className={choosing ? "field sm:max-w-xs" : quiz ? "field max-w-sm" : "field sm:max-w-sm"}
        type="search" value={query} aria-label={prompt} placeholder={prompt}
        onChange={event => controls.set("q", event.target.value, true)} />
    </div>
    {status ?? (filtered.length ? <>
      <RecordTable label={label} columns={columns} rows={pagination.items} />
      <Pagination pagination={pagination} />
    </> : <div className={choosing ? "px-5 pb-5" : "p-8 text-center"}>
      <p className="text-sm text-portal-muted">{empty}</p>
      {choosing && !templates.length && <InstructorLink to="/instructor/challenges" className="btn-secondary mt-3">{text("Bộ thử thách")}</InstructorLink>}
    </div>)}
  </>;
}
