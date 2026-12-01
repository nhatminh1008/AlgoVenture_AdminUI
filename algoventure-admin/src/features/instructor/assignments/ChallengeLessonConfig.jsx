import { useId } from "react";
import { useText } from "../../../preferences/preferencesContext";
import { sortingLessons } from "../../../shared/curriculum/sortOrder.js";
import { collectionOperations, collectionChallenges } from "../../../shared/curriculum/collectionLessons.js";
import { MIN_TIME_LIMIT_SECONDS, MAX_TIME_LIMIT_SECONDS, startingValues, timeLimitError } from "./challengeTemplate";

const lessonsWithStartingValues = new Set([
  "bubble", "selection", "insertion", "merge", "quick", "stack-push", "stack-pop", "stack-peek",
]);

export default function ChallengeLessonConfig({ id, name, config, sortPolicy, startingOrderError,
  showErrors, disabled, onInvalid, onChange }) {
  const text = useText();
  const fieldId = useId();
  const stack = id.startsWith("stack-");
  const hasStartingValues = lessonsWithStartingValues.has(id);
  const inputError = hasStartingValues && (showErrors || startingOrderError)
    ? startingValues(id, config, sortPolicy).error || startingOrderError
    : undefined;
  const inputHintId = fieldId + "-hint";
  const inputErrorId = fieldId + "-error";
  const limit = config?.timeLimitSeconds;
  const limitError = showErrors || (typeof limit === "number" && limit < MIN_TIME_LIMIT_SECONDS)
    ? timeLimitError(limit)
    : "";
  const limitErrorId = fieldId + "-time-error";
  const configure = (field, value) => onChange({ ...config, [field]: value });
  return <fieldset disabled={disabled} className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4">
    <legend className="px-2 text-sm font-bold">{text("Cấu hình ")} {name}</legend>
    <label className="instructor-pick flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(config)} onChange={event => {
      onChange(event.target.checked ? { timeLimitSeconds: 300, difficulty: "easy" } : null);
    }} />{text("Tùy chỉnh cho bài giao này")}</label>
    {config && <>
      <label className="block">
        <span className="field-label">{text("Thời gian làm bài (giây)")}</span>
        <input className="field" type="number" min={MIN_TIME_LIMIT_SECONDS} max={MAX_TIME_LIMIT_SECONDS} required
          value={limit ?? ""} aria-invalid={limitError ? true : undefined}
          aria-describedby={limitError ? limitErrorId : undefined}
          onInvalid={onInvalid}
          onChange={e => configure("timeLimitSeconds", e.target.value === "" ? "" : e.target.valueAsNumber)} />
        {limitError && <span id={limitErrorId} className="mt-1 block text-sm text-red-700">{text(limitError)}</span>}
      </label>
      <label className="block">
        <span className="field-label">{text("Độ khó")}</span>
        <select className="field" disabled={collectionOperations.has(id)} value={collectionOperations.has(id) ? "easy" : config.difficulty}
          onChange={e => configure("difficulty", e.target.value)}>
          <option value="easy">{text("Dễ")}</option>
          {!collectionOperations.has(id) && <><option value="medium">{text("Vừa")}</option><option value="hard">{text("Khó")}</option></>}
        </select>
      </label>
      {sortingLessons.has(id) && <label className="block">
        <span className="field-label">{text("Chiều sắp xếp", "Sort order")}</span>
        <select className="field" value={config.sortOrder ?? ""} onChange={e => {
          const next = { ...config };
          if (e.target.value) next.sortOrder = e.target.value;
          else delete next.sortOrder;
          onChange(next);
        }}>
          <option value="">{text("Theo cấu hình bài học", "Use lesson settings")}</option>
          <option value="random">{text("Ngẫu nhiên 50/50", "Random 50/50")}</option>
          <option value="ascending">{text("Tăng dần (nhỏ đến lớn)", "Ascending (small to large)")}</option>
          <option value="descending">{text("Giảm dần (lớn đến nhỏ)", "Descending (large to small)")}</option>
        </select>
      </label>}
      {hasStartingValues ? <label className="block"><span className="field-label">{text("Chuỗi số ban đầu")}</span><input className="field" value={Array.isArray(config.input) ? config.input.join(", ") : config.input ?? ""} placeholder="VD: 8, 3, 6, 2, 5"
        aria-invalid={inputError ? true : undefined}
        aria-describedby={inputError ? `${inputErrorId} ${inputHintId}` : inputHintId}
        onChange={(event) => {
          const next = { ...config };
          if (event.target.value.trim()) next.input = event.target.value;
          else delete next.input;
          onChange(next);
        }} />
        {inputError && <span id={inputErrorId} className="mt-1 block text-sm text-red-700">{text(inputError)}</span>}
        <span id={inputHintId} className="mt-1 block text-xs text-slate-500">{text("2–8 số nguyên từ -99 đến 99. Để trống để tạo đề theo độ khó. Cấu hình được giữ cố định sau khi giao.")}</span>
        {stack && <span className="mt-1 block text-xs text-slate-500">{id === "stack-push"
          ? text("Thẻ được đưa vào ngăn xếp theo thứ tự nhập.", "Cards are pushed in the order entered.")
          : text("Nhập từ đáy lên đỉnh. Số cuối cùng là đỉnh ngăn xếp.", "Enter values from bottom to top. The last value starts on top.")}</span>}
      </label> : (collectionOperations.has(id) || collectionChallenges.has(id)) ? null : <p className="text-xs text-slate-500">{text(
        "Cấu hình được lưu cùng bài giao và đang chờ tích hợp vào mục Bài được giao trong Unity.",
        "Settings are saved with the assignment. Support in Unity’s assignment area is pending.",
      )}</p>}
    </>}
  </fieldset>;
}
