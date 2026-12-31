import { configuredStages, difficulties, hasStageSelection } from "../../../shared/curriculum/challengeStages.js";
import { sortingLessons, startingOrderError } from "../../../shared/curriculum/sortOrder.js";
export { configuredStages, difficulties, hasStageSelection, isStagedLesson } from "../../../shared/curriculum/challengeStages.js";

export const MIN_TIME_LIMIT_SECONDS = 30;
export const MAX_TIME_LIMIT_SECONDS = 3600;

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
  const lessonConfigs = {};
  for (const id of form.lessonIds) {
    const config = structuredClone(form.lessonConfigs?.[id] ?? {});
    if (!hasStageSelection(id, config)) {
      const error = timeLimitError(config.timeLimitSeconds ?? 300);
      if (error) throw new Error(error);
      config.timeLimitSeconds ??= 300;
      delete config.stages;
      if (config.input != null) {
        const parsed = startingValues(id, config, sortPolicies?.[id]);
        if (parsed.error) throw new Error(parsed.error);
        config.input = parsed.input;
        delete config.difficulty;
      } else config.difficulty = "easy";
    } else {
      const chosen = configuredStages(id, config);
      const used = new Set();
      if (!chosen.length) throw new Error("Hãy chọn ít nhất một chặng.");
      config.stages = chosen.map(({ stage, timeLimitSeconds = 300 }) => {
        if (![1, 2, 3].includes(stage) || used.has(stage)) throw new Error("Danh sách chặng không hợp lệ.");
        used.add(stage);
        const error = timeLimitError(timeLimitSeconds);
        if (error) throw new Error(error);
        return { stage, timeLimitSeconds };
      });
      config.timeLimitSeconds = config.stages[0].timeLimitSeconds;
      config.difficulty = difficulties[config.stages[0].stage - 1];
    }
    lessonConfigs[id] = config;
  }
  return { title, description: form.description, algorithmIds: form.lessonIds, algorithmConfigs: lessonConfigs };
}
