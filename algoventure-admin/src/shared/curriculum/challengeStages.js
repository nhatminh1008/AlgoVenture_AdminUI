import { collectionOperations } from "./collectionLessons.js";

export function isStagedLesson(id) {
  return id === "matrix" || /^(matrix|linked|tree|bst)-/.test(id);
}

export const difficulties = ["easy", "medium", "hard"];

export function hasStageSelection(id, config) {
  return !collectionOperations.has(id) && config?.input == null;
}

// Before per-stage delivery, only linked lists issued three boards. Keep the other
// delivered lessons on their single saved difficulty, even if new templates offer three.
export function numberedStages(id, config, delivered) {
  return isStagedLesson(id) && (!delivered || Array.isArray(config?.stages) || id.startsWith("linked-"));
}

export function configuredStages(id, config, delivered = false) {
  if (Array.isArray(config?.stages)) return [...config.stages].sort((a, b) => a.stage - b.stage);
  const timeLimitSeconds = config?.timeLimitSeconds ?? 300;
  if (numberedStages(id, config, delivered)) return [1, 2, 3].map(stage => ({ stage, timeLimitSeconds }));
  return [{ stage: Math.max(difficulties.indexOf(config?.difficulty) + 1, 1), timeLimitSeconds }];
}

export function stageLabel(stage, numbered, text) {
  return numbered
    ? text("Chặng", "Stage") + " " + stage
    : text(["Dễ", "Vừa", "Khó"][stage - 1]);
}

// Both lists describe the delivered scope. Never look up the parent template for a makeup.
export function makeupScope(assignment, text, lessonName = id => id) {
  return assignment.lessonIds.map(id => {
    const config = assignment.lessonConfigs?.[id];
    const name = lessonName(id);
    if (!config) return name;
    if (!hasStageSelection(id, config)) return name + " · " + (config.timeLimitSeconds ?? 300) + " s";
    const numbered = numberedStages(id, config, true);
    const stages = configuredStages(id, config, true).map(({ stage, timeLimitSeconds = 300 }) =>
      stageLabel(stage, numbered, text) + " (" + timeLimitSeconds + " s)");
    return [name, stages.join(" → ")].filter(Boolean).join(" · ");
  }).join(" / ");
}
