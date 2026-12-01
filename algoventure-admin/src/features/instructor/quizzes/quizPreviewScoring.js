import { validateQuizTemplate } from "./quizValidation.js";

export function gradeQuiz(quiz, answers) {
  const error = validateQuizTemplate(quiz, "Published");
  if (error) throw new Error(error);
  const results = quiz.questions.map((question) => {
    const correct = answers[question.id] === question.correctOptionId;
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
