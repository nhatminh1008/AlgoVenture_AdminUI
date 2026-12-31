import { useId } from "react";
import { useText } from "../../../preferences/preferencesContext";
import { sortingLessons } from "../../../shared/curriculum/sortOrder.js";
import { configuredStages, difficulties, hasStageSelection, numberedStages, stageLabel } from "../../../shared/curriculum/challengeStages.js";
import { MIN_TIME_LIMIT_SECONDS, MAX_TIME_LIMIT_SECONDS, startingValues, timeLimitError } from "./challengeTemplate";

const lessonsWithStartingValues = new Set([
  "bubble", "selection", "insertion", "merge", "quick", "stack-push", "stack-pop", "stack-peek",
]);

export default function ChallengeLessonConfig({ id, name, config = {}, sortPolicy, startingOrderError,
  showErrors, disabled, delivered, onInvalid, onChange }) {
  const text = useText();
  const fieldId = useId();
  const stack = id.startsWith("stack-");
  const hasStartingValues = lessonsWithStartingValues.has(id);
  const inputError = hasStartingValues && (showErrors || startingOrderError)
    ? startingValues(id, config, sortPolicy).error || startingOrderError
    : undefined;
  const inputHintId = fieldId + "-hint";
  const inputErrorId = fieldId + "-error";
  const limit = config.timeLimitSeconds ?? 300;
  const stages = configuredStages(id, config, delivered);
  const numbered = numberedStages(id, config, delivered);
  const labelFor = stage => stageLabel(stage, numbered, text);
  const multiple = hasStageSelection(id, config);
  const limitError = showErrors || (typeof limit === "number" && limit < MIN_TIME_LIMIT_SECONDS)
    ? timeLimitError(limit)
    : "";
  const limitErrorId = fieldId + "-time-error";
  const configure = (field, value) => onChange({ ...config, [field]: value });
  return <fieldset disabled={disabled} className="challenge-lesson-config mt-4 rounded-xl border border-slate-200 px-4 pb-4 pt-2">
    <legend className="px-2 text-sm font-bold">{text("Cấu hình ")} {name}</legend>
    {multiple ? <div className="col-span-full space-y-2">
      <span className="field-label">{numbered ? text("Chặng được giao", "Assigned stages") : text("Độ khó")}</span>
      <div className="grid gap-3 sm:grid-cols-3">
        {difficulties.map((level, index) => {
          const stage = index + 1;
          const current = stages.find(item => item.stage === stage);
          const error = current && showErrors && timeLimitError(current.timeLimitSeconds);
          if (delivered && !current) return null;
          const label = labelFor(stage);
          return <div key={level} className="space-y-2 rounded-lg border border-portal-line p-3">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={Boolean(current)} onChange={event =>
                configure("stages", event.target.checked ? [...stages, { stage, timeLimitSeconds: 300 }]
                  : stages.filter(item => item.stage !== stage))} />
              {label}
            </label>
            {current && <label className="block">
              <span className="text-xs text-portal-muted">{text("Thời lượng (giây)", "Time limit (seconds)")}</span>
              <input type="number" className="field" min={MIN_TIME_LIMIT_SECONDS} max={MAX_TIME_LIMIT_SECONDS}
                aria-label={text(`${name} · ${label} (giây)`, `${name} · ${label} (seconds)`)} required
                value={current.timeLimitSeconds ?? 300} onInvalid={onInvalid} aria-invalid={error ? true : undefined}
                onChange={event => configure("stages", stages.map(item => item.stage === stage
                  ? { stage, timeLimitSeconds: event.target.value === "" ? "" : event.target.valueAsNumber } : item))} />
              {error && <span className="text-sm text-red-700">{text(error)}</span>}
            </label>}
          </div>;
        })}
      </div>
      {stages.length ? <p className="text-sm text-portal-muted">{text("Thứ tự mở", "Unlock order")} · {stages.map(item => labelFor(item.stage)).join(" → ")}</p>
        : <p role="alert" className="text-sm text-red-700">{text("Hãy chọn ít nhất một chặng.", "Select at least one stage.")}</p>}
    </div> :
      <label className="block">
        <span className="field-label">{text("Thời gian làm bài (giây)")}</span>
        <input className="field" type="number" min={MIN_TIME_LIMIT_SECONDS} max={MAX_TIME_LIMIT_SECONDS} required
          value={limit ?? ""} aria-invalid={limitError ? true : undefined}
          aria-describedby={limitError ? limitErrorId : undefined}
          onInvalid={onInvalid}
          onChange={e => configure("timeLimitSeconds", e.target.value === "" ? "" : e.target.valueAsNumber)} />
        {limitError && <span id={limitErrorId} className="mt-1 block text-sm text-red-700">{text(limitError)}</span>}
      </label>}
      {sortingLessons.has(id) && <label className="block">
        <span className="field-label">{text("Chiều sắp xếp", "Sort order")}</span>
        <select className="field" value={config.sortOrder ?? ""} onChange={e => {
          const next = { ...config };
          if (e.target.value) next.sortOrder = e.target.value;
          else delete next.sortOrder;
          onChange(next);
        }}>
          <option value="">{text("Theo cấu hình lúc giao bài", "Use lesson settings at delivery")}</option>
          <option value="random">{text("Ngẫu nhiên 50/50", "Random 50/50")}</option>
          <option value="ascending">{text("Tăng dần (nhỏ đến lớn)", "Ascending (small to large)")}</option>
          <option value="descending">{text("Giảm dần (lớn đến nhỏ)", "Descending (large to small)")}</option>
        </select>
      </label>}
      {hasStartingValues && <label className="block"><span className="field-label">{text("Chuỗi số ban đầu")}</span><input className="field" value={Array.isArray(config.input) ? config.input.join(", ") : config.input ?? ""} placeholder={text("VD: 8, 3, 6, 2, 5", "e.g. 8, 3, 6, 2, 5")}
        aria-invalid={inputError ? true : undefined}
        aria-describedby={inputError ? `${inputErrorId} ${inputHintId}` : inputHintId}
        onChange={(event) => {
          const next = { ...config };
          if (event.target.value.trim()) next.input = event.target.value;
          else delete next.input;
          onChange(next);
        }} />
        {inputError && <span id={inputErrorId} className="mt-1 block text-sm text-red-700">{text(inputError)}</span>}
        <span id={inputHintId} className="mt-1 block text-xs text-slate-500">
          {text("2–8 số nguyên từ -99 đến 99. Cấu hình được giữ cố định sau khi giao.",
            "Use 2–8 integers from −99 to 99. Settings are fixed after assignment.")}{" "}
          {config.input != null
            ? text("Mọi lượt chơi dùng nguyên dãy đã nhập, không gán độ khó.",
              "All attempts use your exact values and order, without a difficulty level.")
            : stack ? text("Để trống để hệ thống sinh dãy số.", "Leave blank to generate values automatically.")
            : text("Để trống để tạo đề theo độ khó.", "Leave blank to generate values for the selected difficulty.")}
        </span>
        {stack && <span className="mt-1 block text-xs text-slate-500">{id === "stack-push"
          ? text("Thẻ được đưa vào ngăn xếp theo thứ tự nhập.", "Cards are pushed in the order entered.")
          : text("Nhập từ đáy lên đỉnh. Số cuối cùng là đỉnh ngăn xếp.", "Enter values from bottom to top. The last value starts on top.")}</span>}
      </label>}
  </fieldset>;
}
