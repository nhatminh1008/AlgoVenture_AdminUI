export const MAX_QUESTIONS = 50;
export const DUPLICATE_CHOICE = "các lựa chọn không được trùng nhau.";

export const quizFieldErrorId = (field) => `quiz-error-${field}`;

export function quizFieldProps(field, error) {
  return {
    "data-quiz-field": field,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? quizFieldErrorId(field) : undefined,
  };
}

export function translateQuizError(message, text) {
  if (message === "Some selected students are no longer in this class. Review the recipient list.")
    return text("Một số sinh viên đã rời lớp. Hãy kiểm tra lại danh sách người nhận.", message);
  if (message === "The quiz or classroom is no longer open for delivery.")
    return text("Quiz hoặc lớp học đã ngừng nhận giao bổ sung.", message);
  if (message === "This quiz is already available to the whole class.")
    return text("Tất cả học viên trong lớp đã có quyền mở quiz này.", message);
  if (message === "The deadline must be in the future.")
    return text("Hạn hoàn thành phải ở trong tương lai.", message);
  const question = /^Câu (\d+): (.+)$/.exec(message);
  if (question) {
    const [, number, details] = question;
    return `${text(`Câu ${number}`, `Question ${number}`)}: ${text(details)}`;
  }
  return text(message);
}

export function createQuestion() {
  return {
    id: crypto.randomUUID(),
    prompt: "",
    options: Array.from({ length: 4 }, () => ({
      id: crypto.randomUUID(),
      text: "",
    })),
    correctOptionIds: [],
    explanation: "",
    points: 1,
  };
}

const textWithin = (value, max) => typeof value === "string" && value.length <= max;
const validId = (value) => textWithin(value, 100) && Boolean(value.trim());

// Older templates contain a single choice. An explicit empty list means the author cleared it.
export function correctChoices(question) {
  return question.correctOptionIds ?? (question.correctOptionId ? [question.correctOptionId] : []);
}

export function toggleChoice(values, id) {
  return values.includes(id) ? values.filter(value => value !== id) : [...values, id];
}

export function quizQuestionPayload(question) {
  const data = { ...question, correctOptionIds: correctChoices(question), explanation: question.explanation ?? "" };
  delete data.correctOptionId;
  return data;
}

export function validateQuizFields(quiz, { draft = false } = {}) {
  const errors = {};
  if (!textWithin(quiz.title, 100) || !quiz.title.trim())
    errors.title = "Tên bộ câu hỏi cần có từ 1 đến 100 ký tự.";
  if (!textWithin(quiz.description, 1000)) errors.description = "Hướng dẫn tối đa 1000 ký tự.";
  if (quiz.materialIds !== undefined && (!Array.isArray(quiz.materialIds) ||
      quiz.materialIds.some((id) => typeof id !== "string") ||
      new Set(quiz.materialIds).size !== quiz.materialIds.length))
    errors.materialIds = "Danh sách tài liệu không hợp lệ.";
  if (quiz.due && (!/^\d{4}-\d{2}-\d{2}$/.test(quiz.due) ||
      !Number.isFinite(Date.parse(quiz.due)) || new Date(quiz.due).toISOString().slice(0, 10) !== quiz.due))
    errors.due = "Hạn hoàn thành không hợp lệ.";
  if (!Array.isArray(quiz.questions) || (!draft && quiz.questions.length === 0)) {
    errors.questions = "Thêm ít nhất một câu hỏi.";
    return errors;
  }
  if (quiz.questions.length > MAX_QUESTIONS) errors.questions = "Mỗi bộ có tối đa 50 câu hỏi.";

  const questionIds = new Set();
  quiz.questions.forEach((question, index) => {
    const path = `questions[${index}]`;
    if (!question || !validId(question.id) || questionIds.has(question.id)) {
      errors[path] = "mã câu hỏi không hợp lệ.";
      if (!question) return;
    }
    questionIds.add(question.id);
    if (!textWithin(question.prompt, 2000)) errors[`${path}.prompt`] = "nội dung câu hỏi tối đa 2000 ký tự.";
    else if (!draft && !question.prompt.trim()) errors[`${path}.prompt`] = "nhập nội dung câu hỏi.";

    const options = Array.isArray(question.options) ? question.options : [];
    if (options.length < 2 || options.length > 6) errors[`${path}.options`] = "cần từ 2 đến 6 lựa chọn.";
    const optionIds = new Set();
    const labels = options.map((option) => typeof option?.text === "string" ? option.text.trim().toLowerCase() : "");
    const labelCounts = new Map();
    for (const label of labels) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
    options.forEach((option, optionIndex) => {
      const field = `${path}.options[${optionIndex}].text`;
      if (!option || !validId(option.id) || optionIds.has(option.id) || !textWithin(option.text, 500)) {
        errors[field] = "lựa chọn không hợp lệ hoặc vượt quá 500 ký tự.";
      }
      if (!option) return;
      optionIds.add(option.id);
      if (draft || typeof option.text !== "string") return;
      const label = labels[optionIndex];
      if (!label) errors[field] ??= "hãy nhập nội dung cho lựa chọn này.";
      else if (labelCounts.get(label) > 1) errors[field] ??= DUPLICATE_CHOICE;
    });

    const answers = correctChoices(question);
    if (!Array.isArray(answers) || (!draft && answers.length === 0))
      errors[`${path}.correctOptionIds`] = "chọn ít nhất một đáp án đúng.";
    else if (new Set(answers).size !== answers.length || answers.some(id => !validId(id) || !optionIds.has(id)))
      errors[`${path}.correctOptionIds`] = "đáp án đúng không còn trong các lựa chọn.";
    if (!textWithin(question.explanation, 2000))
      errors[`${path}.explanation`] = "giải thích tối đa 2000 ký tự.";
    if (!Number.isInteger(question.points) || question.points < 1 || question.points > 20)
      errors[`${path}.points`] = "điểm phải là số nguyên từ 1 đến 20.";
  });
  return errors;
}

export function quizQuestionIndex(field) {
  const match = /^questions\[(\d+)\]/.exec(field);
  return match ? Number(match[1]) : -1;
}

export function validateQuizTemplate(quiz) {
  const [field, message] = Object.entries(validateQuizFields(quiz))[0] ?? [];
  if (!field) return "";
  const index = quizQuestionIndex(field);
  return index < 0 ? message : `Câu ${index + 1}: ${message}`;
}
