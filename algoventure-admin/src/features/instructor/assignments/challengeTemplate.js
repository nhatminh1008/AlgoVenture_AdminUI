import { collectionOperations } from "../../../shared/curriculum/collectionLessons.js";
import { sortingLessons, startingOrderError } from "../../../shared/curriculum/sortOrder.js";

export const MIN_TIME_LIMIT_SECONDS = 30;
export const MAX_TIME_LIMIT_SECONDS = 3600;

export function isStagedLesson(id) {
  return id === "matrix" || /^(matrix|linked|tree|bst)-/.test(id);
}

export function timeLimitError(value) {
  if (value === "" || value == null) return "Hãy nhập thời gian làm bài.";
  if (value < MIN_TIME_LIMIT_SECONDS) return "Thời gian làm bài tối thiểu là 30 giây.";
  if (value > MAX_TIME_LIMIT_SECONDS) return "Thời gian làm bài tối đa là 3.600 giây.";
  if (!Number.isInteger(value)) return "Thời gian làm bài phải là số nguyên.";
  return "";
}

function parseStartingValues(value) {
  if (typeof value === "string" && !/^\s*-?\d+(?:[\s,]+-?\d+)*\s*$/.test(value)) {
    return { error: "Nhập chuỗi số nguyên, cách nhau bằng dấu phẩy hoặc khoảng trắng." };
  }
  const input = typeof value === "string" ? value.trim().split(/[\s,]+/).map(Number) : value;
  if (input && (input.length < 2 || input.length > 8 || input.some(n => !Number.isInteger(n) || n < -99 || n > 99))) {
    return { error: "Chuỗi gồm 2–8 số nguyên từ -99 đến 99." };
  }
  return { input };
}

export function startingValues(id, config, sortPolicy) {
  const parsed = parseStartingValues(config?.input);
  if (parsed.error || !sortingLessons.has(id)) return parsed;
  return { ...parsed, error: startingOrderError(parsed.input, config?.sortOrder ?? sortPolicy) };
}

export function buildChallengeTemplate(form, sortPolicies) {
  const title = form.title.trim();
  if (!title || !form.lessonIds.length) return null;
  const selectedIds = new Set(form.lessonIds);
  const lessonConfigs = structuredClone(Object.fromEntries(Object.entries(form.lessonConfigs ?? {})
    .filter(([id]) => selectedIds.has(id))));
  for (const [id, config] of Object.entries(lessonConfigs)) {
    const limitError = timeLimitError(config.timeLimitSeconds);
    if (limitError) throw new Error(limitError);
    if (collectionOperations.has(id)) config.difficulty = "easy";
    if (config.input != null) {
      const { input, error } = startingValues(id, config, sortPolicies?.[id]);
      if (error) throw new Error(error);
      config.input = input;
    }
  }
  return { title, description: form.description, algorithmIds: form.lessonIds, algorithmConfigs: lessonConfigs };
}
