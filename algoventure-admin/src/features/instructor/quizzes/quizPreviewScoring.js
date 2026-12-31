import { correctChoices, validateQuizTemplate } from "./quizValidation.js";

export function gradeQuiz(quiz, answers) {
  const error = validateQuizTemplate(quiz);
  if (error) throw new Error(error);
  const results = quiz.questions.map((question) => {
    const value = answers[question.id];
    const selected = Array.isArray(value) ? value : value == null ? [] : [value];
    const expected = correctChoices(question);
    const correct = expected.length === selected.length && expected.every(id => selected.includes(id));
    return {
      questionId: question.id,
      correct,
      points: correct ? question.points : 0,
      maxPoints: question.points,
    };
  });
  return {
    results,
    score: results.reduce((sum, result) => sum + result.points, 0),
    maxScore: results.reduce((sum, result) => sum + result.maxPoints, 0),
    correctCount: results.filter((result) => result.correct).length,
  };
}
