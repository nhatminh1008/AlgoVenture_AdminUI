import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { difficultyLabels } from "../recordLabels.js";
import { sortingLessons } from "../../../shared/curriculum/sortOrder.js";
import { collectionOperations } from "../../../shared/curriculum/collectionLessons.js";
import { useState } from "react";
import { Clock3, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { updateLesson } from "./lessonService";
import { lessonNameError } from "./lessonValidation.js";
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
  const [nameTouched, setNameTouched] = useState(false);
  const nameError = nameTouched ? lessonNameError(form.name, text) : "";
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
  async function save(e) {
    e.preventDefault();
    if (isSaving) return;
    setNameTouched(true);
    if (lessonNameError(form.name, text)) return;
    setIsSaving(true);
    try {
      const { name, difficulty, status } = form;
      const { sortOrder, timeLimit, timeLimitsByDifficulty, hintsAllowed, prerequisites } = form.config;
      const submittedOverrides = Object.fromEntries(Object.entries(timeLimitsByDifficulty ?? {})
        .map(([key, value]) => [key, timeLimitValue(value)]));
      const rows = await updateLesson(lesson.id, {
        name: name.trim(), difficulty, status,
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
    <form onSubmit={save} className="lesson-config-grid">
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
              <span className="field-label">{text("Tên hiển thị")}</span>
              <input id="lesson-display-name" className="field" required maxLength={100} value={form.name}
                aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "lesson-name-help lesson-name-error" : "lesson-name-help"}
                onBlur={() => setNameTouched(true)}
                onInvalid={(event) => { event.preventDefault(); setNameTouched(true); event.currentTarget.focus(); }}
                onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <span id="lesson-name-help" className="lesson-config-help">{text(
                "Thông tin bắt buộc · tối đa 100 ký tự.", "Required · up to 100 characters.")}</span>
              {nameError && <p id="lesson-name-error" role="alert" className="text-sm text-red-600">{nameError}</p>}
            </label>
            <label>
              <span className="field-label">{text("Trạng thái")}</span>
              <select className="field" value={form.status} aria-describedby="lesson-status-note"
                onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Publish">{text("Đã công bố", "Published")}</option>
                <option value="Unpublished">{text("Chưa công bố", "Unpublished")}</option>
              </select>
              <span id="lesson-status-note" className="lesson-config-help">{text(
                "Chưa công bố sẽ khóa bài và giữ tiến độ.",
                "Unpublishing locks the lesson and keeps progress.",
              )}</span>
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
            {lesson.hasDifficultyPresets && !collectionOperations.has(lesson.id) && <label>
              <span className="field-label">{text("Độ khó mở sẵn", "Initially unlocked difficulty")}</span>
              <select className="field" value={form.difficulty} aria-describedby="lesson-difficulty-note"
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                {["Easy", "Medium", "Hard"].map((v) => (
                  <option key={v} value={v}>{text(difficultyLabels[v], v)}</option>
                ))}
              </select>
              <span id="lesson-difficulty-note" className="lesson-config-help">{text(
                "Easy mở Easy; Medium mở Easy và Medium; Hard mở cả ba. Các mức còn lại mở theo tiến độ thực.",
                "Easy opens Easy; Medium opens Easy and Medium; Hard opens all three. Other levels unlock through recorded progress.",
              )}</span>
            </label>}
          </div>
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
            setNameTouched(false);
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
  );
}
