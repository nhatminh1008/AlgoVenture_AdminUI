import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { difficultyLabels } from "../recordLabels.js";
import { sortingLessons } from "../../../shared/curriculum/sortOrder.js";
import { collectionOperations } from "../../../shared/curriculum/collectionLessons.js";
import { useState } from "react";
import { Clock3, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { updateLesson } from "./lessonService";
import AdminConfirmDialog from "../AdminConfirmDialog";
import LessonScoringRules from "./LessonScoringRules";

const timeLimitFields = {
  general: "config.timeLimit",
  easy: "config.timeLimitsByDifficulty[easy]",
  medium: "config.timeLimitsByDifficulty[medium]",
  hard: "config.timeLimitsByDifficulty[hard]",
};

function timeLimitValue(value) {
  const input = String(value ?? "").trim();
  const seconds = Number(input);
  return input !== "" && Number.isFinite(seconds) ? seconds : null;
}

export default function LessonConfigurationForm({ lesson, onSaved }) {
  const text = useText();
  const toast = useActionToast();
  const [form, setForm] = useState(() => structuredClone(lesson));
  const [isSaving, setIsSaving] = useState(false);
  const [timeLimitErrors, setTimeLimitErrors] = useState({});
  const required = lesson.requiredPrerequisites ?? [];
  const hasTimeOverrides = lesson.hasDifficultyTimeLimits ?? lesson.hasDifficultyPresets;
  const usesStages = hasTimeOverrides && !lesson.hasDifficultyPresets;
  const { timeLimit, timeLimitsByDifficulty } = form.config;
  const overrides = timeLimitsByDifficulty ?? {};
  const timeLimitError = timeLimitErrors[timeLimitFields.general];
  function config(key, value) {
    setForm((previous) => ({
      ...previous,
      config: { ...previous.config, [key]: value },
    }));
  }
  function clearTimeLimitError(key) {
    setTimeLimitErrors((errors) => ({ ...errors, [timeLimitFields[key]]: undefined }));
  }
  const [confirming, setConfirming] = useState(false);
  const unpublishing = lesson.status === "Publish" && form.status === "Unpublished";
  const count = lesson.openAssignmentCount;
  function requestSave(event) {
    event.preventDefault();
    if (unpublishing) setConfirming(true);
    else save();
  }
  async function save() {
    setConfirming(false);
    if (isSaving) return;
    setIsSaving(true);
    try {
      const { sortOrder, timeLimit, timeLimitsByDifficulty, hintsAllowed, prerequisites } = form.config;
      const submittedOverrides = Object.fromEntries(Object.entries(timeLimitsByDifficulty ?? {})
        .map(([key, value]) => [key, timeLimitValue(value)]));
      const rows = await updateLesson(lesson.id, {
        difficulty: lesson.difficulty,
        status: form.status,
        config: { sortOrder, timeLimit: timeLimitValue(timeLimit), timeLimitsByDifficulty: submittedOverrides, hintsAllowed,
          prerequisites: prerequisites.filter((id) => !required.includes(id)) },
      });
      onSaved(rows);
      const saved = rows.find((row) => row.id === lesson.id);
      if (saved) setForm(structuredClone(saved));
      setTimeLimitErrors({});
      toast(text("Đã lưu cấu hình."));
    } catch (f) {
      const errors = f.fields ?? {};
      setTimeLimitErrors(errors);
      if (!Object.values(timeLimitFields).some((field) => errors[field])) toast(f.message, true);
    } finally {
      setIsSaving(false);
    }
  }
  return (
    <>
    {confirming && <AdminConfirmDialog title={text("Ngừng công bố bài học?", "Unpublish lesson?")}
      busy={isSaving} confirmLabel={text("Ngừng công bố", "Unpublish")} onConfirm={save} onClose={() => setConfirming(false)}>
      <p className="font-semibold">{text(lesson.name)}</p>
      {count != null && <p className="my-2">{text("Số bộ thử thách đang mở có bài này", "Open assignments using this lesson")} · {count}</p>}
      <p>{text("Học viên sẽ không thể mở hoặc nộp bài này, kể cả trong lớp. Tiến độ đã lưu được giữ nguyên. Nên chờ các bộ thử thách hết hạn trước khi ẩn bài.",
        "Learners will be unable to open or submit this lesson, including in class. Saved progress is retained. Consider waiting for open assignments to end.")}</p>
    </AdminConfirmDialog>}
    <form onSubmit={requestSave} className="lesson-config-grid">
      <fieldset disabled={isSaving} className="lesson-config-settings">
        <section className="panel lesson-config-card" aria-labelledby="lesson-general-title">
          <div className="lesson-config-card-head">
            <span className="lesson-config-icon" aria-hidden="true"><SlidersHorizontal size={19} /></span>
            <div>
              <h2 id="lesson-general-title">{text("Thông tin bài học", "Lesson settings")}</h2>
            </div>
          </div>
          <div className="lesson-config-fields">
            <label>
              <span className="field-label">{text("Trạng thái")}</span>
              <select className="field" value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Publish">{text("Đã công bố", "Published")}</option>
                <option value="Unpublished">{text("Chưa công bố", "Unpublished")}</option>
              </select>
            </label>
            {(lesson.hasSortOrder ?? sortingLessons.has(lesson.id)) && <label>
              <span className="field-label">{text("Chiều sắp xếp", "Sort order")}</span>
              <select className="field" value={form.config.sortOrder ?? "random"}
                onChange={(e) => config("sortOrder", e.target.value)}>
                <option value="random">{text("Ngẫu nhiên 50/50", "Random 50/50")}</option>
                <option value="ascending">{text("Tăng dần (nhỏ đến lớn)", "Ascending (small to large)")}</option>
                <option value="descending">{text("Giảm dần (lớn đến nhỏ)", "Descending (large to small)")}</option>
              </select>
            </label>}
            {collectionOperations.has(lesson.id) && <div>
              <span className="field-label">{text("Độ khó")}</span>
              <p className="lesson-config-fixed">{text("Một mức · Dễ", "Single level · Easy")}</p>
            </div>}
          </div>
          {count > 0 && <p className="text-sm font-medium" role="status">
            {text("Số bộ thử thách đang mở có bài này", "Open assignments using this lesson")} · {count}
          </p>}
          {lesson.hasHints && <label className="lesson-config-check admin-check-option">
            <input type="checkbox" checked={form.config.hintsAllowed}
              onChange={(e) => config("hintsAllowed", e.target.checked)} />
            {text("Hiện gợi ý bước tiếp theo khi làm sai hoặc hết giờ", "Show a next-step hint after a mistake or timeout")}
          </label>}
        </section>

        <section className="panel lesson-config-card" aria-labelledby="lesson-timing-title">
          <div className="lesson-config-card-head">
            <span className="lesson-config-icon" aria-hidden="true"><Clock3 size={19} /></span>
            <div>
              <h2 id="lesson-timing-title">{text("Thời gian thử thách", "Challenge timing")}</h2>
            </div>
          </div>
          <div className="lesson-config-default-limit">
            <label className="field-label" htmlFor="lesson-default-time-limit">{text("Giới hạn thời gian chung (giây)")}</label>
            <input className="field tabular-nums" id="lesson-default-time-limit" inputMode="numeric" value={timeLimit}
              aria-required="true" aria-invalid={timeLimitError ? true : undefined}
              aria-describedby={timeLimitError ? "lesson-default-time-error" : undefined}
              onChange={(e) => {
                config("timeLimit", e.target.value);
                clearTimeLimitError("general");
              }} />
            {timeLimitError && <p id="lesson-default-time-error" role="alert" className="mt-1 text-sm text-red-700">
              {text(timeLimitError)}
            </p>}
          </div>
          {hasTimeOverrides && <fieldset className="lesson-config-overrides">
            <legend className="field-label">{usesStages ? text("Giới hạn theo chặng (giây)", "Time limits by stage (seconds)")
              : text("Giới hạn theo độ khó (giây)", "Time limits by difficulty (seconds)")}</legend>
            <p className="mb-3 text-sm text-portal-muted">{text("Để trống để dùng thời gian chung. Giá trị riêng được ưu tiên.",
              "Leave blank to use the default. Individual limits take priority.")}</p>
            <div className="lesson-config-override-grid">
              {["Easy", "Medium", "Hard"].map((difficulty, index) => {
                const key = difficulty.toLowerCase();
                const limit = overrides[key];
                const error = timeLimitErrors[timeLimitFields[key]];
                const errorId = `lesson-time-${key}-error`;
                return <div key={key}>
                  <label className="field-label" htmlFor={`lesson-time-${key}`}>{usesStages ? text(`Chặng ${index + 1}`, `Stage ${index + 1}`)
                    : text(difficultyLabels[difficulty], difficulty)}</label>
                  <input id={`lesson-time-${key}`} className="field tabular-nums" inputMode="numeric" value={limit ?? ""}
                    aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      const next = { ...overrides };
                      if (event.target.value.trim() === "") delete next[key];
                      else next[key] = event.target.value;
                      config("timeLimitsByDifficulty", next);
                      clearTimeLimitError(key);
                    }} />
                  {error && <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">{text(error)}</p>}
                </div>;
              })}
            </div>
          </fieldset>}
        </section>

        <div className="lesson-config-actions">
          <button type="button" className="btn-secondary" onClick={() => {
            setForm(structuredClone(lesson));
            setTimeLimitErrors({});
          }}>
            <RotateCcw size={16} aria-hidden="true" />{text("Hoàn tác")}
          </button>
          <button type="submit" className="btn-primary">
            <Save size={16} aria-hidden="true" />{isSaving ? text("Đang lưu…") : text("Lưu cấu hình")}
          </button>
        </div>
      </fieldset>
      <LessonScoringRules />
    </form>
    </>
  );
}
