import test from "node:test";
import assert from "node:assert/strict";
import { createQuestion, translateQuizError, validateQuizTemplate } from "../src/features/instructor/quizzes/quizValidation.js";
import { english } from "../src/preferences/english.js";
import { gradeQuiz } from "../src/features/instructor/quizzes/quizPreviewScoring.js";
import { canAddQuizRecipients } from "../src/features/instructor/quizzes/quizStatus.js";

test("a library quiz can be saved incomplete without a classroom and must be complete before delivery", () => {
  const draft = { title: "Library quiz", description: "", questions: [createQuestion()] };
  assert.equal(validateQuizTemplate(draft, "Draft"), "");
  assert.match(validateQuizTemplate(draft, "Published"), /nhập nội dung câu hỏi/);
  assert.equal(validateQuizTemplate({ ...draft, questions: fixture().questions }, "Published"), "");
});

test("quiz validation localizes the question number and message", () => {
  const message = validateQuizTemplate({ ...fixture(), questions: [createQuestion()] }, "Published");
  assert.equal(message, "Câu 1: nhập nội dung câu hỏi.");
  assert.equal(
    translateQuizError(message, (vi, en = english[vi]) => en ?? vi),
    "Question 1: enter a question prompt.",
  );
});

test("recipient supplementation is limited to open, scoped quizzes and their original UTC+7 deadline", () => {
  const quiz = { ...fixture(), recipientCount: 1 };
  assert.ok(canAddQuizRecipients(quiz));
  assert.ok(!canAddQuizRecipients({ ...quiz, recipientCount: null }));
  assert.ok(!canAddQuizRecipients({ ...quiz, status: "Draft" }));
  assert.ok(!canAddQuizRecipients({ ...quiz, status: "Closed" }));
  assert.ok(!canAddQuizRecipients({ ...quiz, archivedAt: "2026-11-27" }));
  assert.ok(!canAddQuizRecipients(quiz, "2026-11-27"));
  const timed = { ...quiz, due: "2026-11-28", dueTime: "21:30:00" };
  assert.ok(canAddQuizRecipients(timed, null, Date.parse("2026-11-28T14:29:59Z")));
  assert.ok(!canAddQuizRecipients(timed, null, Date.parse("2026-11-28T14:30:00Z")));
  const dateOnly = { ...quiz, due: "2026-11-28" };
  assert.ok(canAddQuizRecipients(dateOnly, null, Date.parse("2026-11-28T16:59:59Z")));
  assert.ok(!canAddQuizRecipients(dateOnly, null, Date.parse("2026-11-28T17:00:00Z")));
});

function fixture() {
  return {
    id: "quiz-1",
    classId: "sorting-basic",
    title: "Sorting quiz",
    description: "",
    due: "",
    status: "Published",
    materialIds: [],
    questions: [
      {
        id: "q1",
        prompt: "Bubble Sort compares which elements?",
        options: [
          { id: "a", text: "Adjacent elements" },
          { id: "b", text: "Only first and last" },
        ],
        correctOptionId: "a",
        explanation: "It compares neighboring elements.",
        points: 3,
      },
    ],
  };
}
test("drafts can be incomplete while publishing requires complete questions and a correct answer", () => {
  const draft = {
    ...fixture(),
    status: "Draft",
    questions: [createQuestion()],
  };
  assert.equal(validateQuizTemplate(draft, "Draft"), "");
  assert.notEqual(
    validateQuizTemplate(draft, "Published"),
    "",
  );
  assert.notEqual(validateQuizTemplate({ ...fixture(), questions: [] }, "Published"), "");
  const quiz = fixture();
  quiz.questions[0].correctOptionId = "";
  assert.notEqual(validateQuizTemplate(quiz, "Published"), "");
});
test("publishing rejects duplicate choices, invalid points and removed correct answers", () => {
  for (const mutate of [
    (q) => {
      q.options[1].text = " adjacent elements ";
    },
    (q) => {
      q.points = 1.5;
    },
    (q) => {
      q.correctOptionId = "deleted";
    },
    (q) => {
      q.options = [];
    },
    (q) => {
      q.prompt = " ";
    },
  ]) {
    const quiz = fixture();
    mutate(quiz.questions[0]);
    assert.notEqual(validateQuizTemplate(quiz, "Published"), "");
  }
});
test("quiz validates material references, dates and question limits", () => {
  assert.notEqual(
    validateQuizTemplate({ ...fixture(), materialIds: ["same", "same"] }, "Published"),
    "",
  );
  assert.notEqual(
    validateQuizTemplate({ ...fixture(), due: "2026-02-31" }, "Published"),
    "",
  );
  assert.notEqual(
    validateQuizTemplate(
      { ...fixture(), questions: Array.from({ length: 51 }, createQuestion) },
      "Published",
    ),
    "",
  );
});
test("weighted grading uses stable IDs even after reordering options", () => {
  const quiz = fixture();
  quiz.questions[0].options.reverse();
  quiz.questions.push({
    ...structuredClone(quiz.questions[0]),
    id: "q2",
    points: 2,
  });
  const result = gradeQuiz(quiz, { q1: "a", q2: "b" });
  assert.equal(result.score, 3);
  assert.equal(result.maxScore, 5);
  assert.equal(result.correctCount, 1);
  assert.equal(gradeQuiz(quiz, {}).score, 0);
  assert.equal(gradeQuiz(quiz, { q1: "injected", q2: "injected" }).score, 0);
});
