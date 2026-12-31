import { useText } from "../../../preferences/preferencesContext";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import QuizFieldError from "./QuizFieldError";
import { correctChoices, quizFieldProps, toggleChoice } from "./quizValidation";

export default function QuizQuestionEditor({
  question,
  visibleError,
  index,
  isSaving,
  isLast,
  onChange,
  onMove,
  onRemove,
}) {
  const text = useText();
  const path = `questions[${index}]`;
  const prompt = `${path}.prompt`;
  const options = `${path}.options`;
  const answers = correctChoices(question);
  const correctAnswer = `${path}.correctOptionIds`;
  const explanation = `${path}.explanation`;
  const points = `${path}.points`;
  return (
    <section
      id={`question-${question.id}`}
      className="instructor-compact-panel panel quiz-question-editor p-5 sm:p-6"
      aria-label={text(`Soạn câu ${index + 1}`, `Edit question ${index + 1}`)}
      tabIndex={-1}
      {...quizFieldProps(path, visibleError(path))}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="quiz-question-title"><span>{String(index + 1).padStart(2, "0")}</span>{text("Câu hỏi ")} {index + 1}</h2>
        <div className="quiz-question-controls flex gap-1">
          <button
            className="rounded-lg p-2 hover:bg-slate-50"
            disabled={isSaving || index === 0}
            aria-label={text(`Đưa câu ${index + 1} lên`, `Move question ${index + 1} up`)}
            onClick={() => onMove(-1)}
          >
            <ArrowUp size={16} />
          </button>
          <button
            className="rounded-lg p-2 hover:bg-slate-50"
            disabled={isSaving || isLast}
            aria-label={text(`Đưa câu ${index + 1} xuống`, `Move question ${index + 1} down`)}
            onClick={() => onMove(1)}
          >
            <ArrowDown size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-red-500 hover:bg-red-50"
            disabled={isSaving}
            aria-label={text(`Xóa câu ${index + 1}`, `Delete question ${index + 1}`)}
            onClick={() => {
              if (
                question.prompt.trim() &&
                !window.confirm(text(`Xóa câu ${index + 1}?`, `Delete question ${index + 1}?`))
              )
                return;
              onRemove();
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <QuizFieldError field={path} error={visibleError(path)} />
      <label className="mb-5 block">
        <span className="field-label">{text("Nội dung câu hỏi *")}</span>
        <textarea
          className="field"
          {...quizFieldProps(prompt, visibleError(prompt))}
          aria-label={text("Nội dung câu hỏi *")}
          disabled={isSaving}
          rows={3}
          maxLength={2000}
          value={question.prompt}
          onChange={(event) =>
            onChange({
              prompt: event.target.value,
            })
          }
          placeholder={text("Nhập câu hỏi về thuật toán hoặc cấu trúc dữ liệu...")}
        />
        <QuizFieldError field={prompt} error={visibleError(prompt)} />
      </label>
      <fieldset disabled={isSaving} tabIndex={-1} {...quizFieldProps(options, visibleError(options))}>
        <legend className="field-label">
          {text("Lựa chọn và đáp án đúng")}
        </legend>
        <p className="mb-3 text-sm text-portal-muted">
          {text("Chọn tất cả đáp án đúng. Sinh viên chỉ có điểm khi chọn đủ và không chọn sai.", "Mark every correct choice. Only an exact match earns points.")}
        </p>
        <QuizFieldError field={options} error={visibleError(options)} />
        <QuizFieldError field={correctAnswer} error={visibleError(correctAnswer)} />
        <div className="space-y-2">
          {question.options.map((option, optionIndex) => {
            const letter = String.fromCharCode(65 + optionIndex);
            const isCorrect = answers.includes(option.id);
            const field = `${options}[${optionIndex}].text`;
            const choiceError = visibleError(field);
            return (
              <div
                key={option.id}
                className={`quiz-option grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl border p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] ${isCorrect ? "border-portal-line-strong bg-portal-lavender/50" : "border-slate-200"}`}
              >
                <span className="text-xs font-bold text-slate-500">{letter}</span>
                <div className="col-start-2 row-start-1 min-w-0">
                  <input
                    className="field"
                    aria-label={`${text("Lựa chọn", "Choice")} ${letter}`}
                    {...quizFieldProps(field, choiceError)}
                    maxLength={500}
                    value={option.text}
                    onChange={(event) =>
                      onChange({
                        options: question.options.map((item) =>
                          item.id === option.id
                            ? { ...item, text: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <QuizFieldError field={field} error={choiceError} />
                </div>
                <label className="quiz-option-correct col-span-2 col-start-2 row-start-2 inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm font-medium text-portal-purple-strong sm:col-span-1 sm:col-start-3 sm:row-start-1">
                  <input
                    type="checkbox"
                    name={`correct-${question.id}`}
                    className="h-4 w-4 shrink-0 accent-portal-purple"
                    checked={isCorrect}
                    {...quizFieldProps(correctAnswer, visibleError(correctAnswer))}
                    onChange={() => onChange({ correctOptionIds: toggleChoice(answers, option.id) })}
                  />
                  {isCorrect
                    ? text(`${letter} là đáp án đúng`, `${letter} is correct`)
                    : text(`Đánh dấu ${letter} là đáp án đúng`, `Mark ${letter} as correct`)}
                </label>
                <button
                  disabled={question.options.length <= 2}
                  className="quiz-option-remove col-start-3 row-start-1 p-1 text-slate-400 hover:text-red-500 sm:col-start-4"
                  aria-label={`${text("Xóa lựa chọn", "Delete choice")} ${letter}`}
                  onClick={() =>
                    onChange({
                      options: question.options.filter((item) => item.id !== option.id),
                      correctOptionIds: answers.filter(id => id !== option.id),
                    })
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
        <button
          className="instructor-touch-link mt-3 inline-flex items-center gap-1 text-xs font-semibold text-portal-purple-strong disabled:text-slate-400"
          disabled={question.options.length >= 6}
          onClick={() =>
            onChange({
              options: [
                ...question.options,
                { id: crypto.randomUUID(), text: "" },
              ],
            })
          }
        >
          <Plus size={14} />
          {text("Thêm lựa chọn")}
        </button>
      </fieldset>
      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_100px]">
        <label>
          <span className="field-label">{text("Giải thích đáp án")}</span>
          <textarea
            className="field"
            {...quizFieldProps(explanation, visibleError(explanation))}
            aria-label={text("Giải thích đáp án")}
            disabled={isSaving}
            rows={2}
            maxLength={2000}
            value={question.explanation}
            onChange={(event) =>
              onChange({
                explanation: event.target.value,
              })
            }
            placeholder={text("Vì sao đáp án này đúng?")}
          />
          <QuizFieldError field={explanation} error={visibleError(explanation)} />
        </label>
        <label>
          <span className="field-label">{text("Trọng số", "Weight")}</span>
          <input
            type="number"
            className="field"
            {...quizFieldProps(points, visibleError(points))}
            aria-label={text("Điểm")}
            disabled={isSaving}
            min={1}
            max={20}
            step={1}
            value={question.points}
            onChange={(event) =>
              onChange({
                points:
                  event.target.value === ""
                    ? ""
                    : Number(event.target.value),
              })
            }
          />
          <QuizFieldError field={points} error={visibleError(points)} />
        </label>
      </div>
    </section>
  );
}
