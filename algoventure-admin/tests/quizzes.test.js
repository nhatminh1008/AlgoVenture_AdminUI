import test from "node:test";
import assert from "node:assert/strict";
import { createQuestion, DUPLICATE_CHOICE, quizQuestionIndex, translateQuizError, validateQuizFields, validateQuizTemplate } from "../src/features/instructor/quizzes/quizValidation.js";
import { english } from "../src/preferences/english.js";
import { gradeQuiz } from "../src/features/instructor/quizzes/quizPreviewScoring.js";
import { canAddQuizRecipients } from "../src/features/instructor/quizzes/quizStatus.js";

test("a library quiz needs complete content and can omit instructions, explanation and a classroom", () => {
  const draft = { title: "Library quiz", description: "", questions: [createQuestion()] };
  assert.match(validateQuizTemplate(draft), /nhập nội dung câu hỏi/);
  assert.equal(validateQuizTemplate({ ...draft, questions: [{ ...fixture().questions[0], explanation: "" }] }), "");
});

test("quiz validation localizes the question number and message", () => {
  const message = validateQuizTemplate({ ...fixture(), questions: [createQuestion()] });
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
test("empty questions, prompts, choices and correct answers are linked to their own fields", () => {
  const draft = {
    ...fixture(),
    status: "Draft",
    questions: [createQuestion()],
  };
  assert.ok(validateQuizFields({ ...draft, questions: [] }).questions);
  const fields = validateQuizFields(draft);
  assert.ok(fields["questions[0].prompt"]);
  assert.ok(fields["questions[0].options[0].text"]);
  assert.ok(fields["questions[0].correctOptionId"]);
  assert.notEqual(fields["questions[0].options[1].text"], DUPLICATE_CHOICE);
  const quiz = fixture();
  quiz.questions[0].correctOptionId = "removed";
  assert.match(validateQuizFields(quiz)["questions[0].correctOptionId"], /không còn/);
});
test("validation rejects duplicate choices, invalid points and removed correct answers", () => {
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
    assert.notEqual(validateQuizTemplate(quiz), "");
  }
});
test("quiz validates material references, dates and question limits", () => {
  assert.notEqual(
    validateQuizTemplate({ ...fixture(), materialIds: ["same", "same"] }),
    "",
  );
  assert.notEqual(
    validateQuizTemplate({ ...fixture(), due: "2026-02-31" }),
    "",
  );
  const quiz = fixture();
  const question = quiz.questions[0];
  quiz.questions = Array.from({ length: 50 }, (_, index) => ({ ...question, id: `q${index}` }));
  assert.deepEqual(validateQuizFields(quiz), {});
  quiz.questions.push({ ...question, id: "extra" });
  assert.ok(validateQuizFields(quiz).questions);
});

test("duplicate choices report both fields on the correct question, including across editor pages", () => {
  const quiz = fixture();
  const question = quiz.questions[0];
  quiz.questions = Array.from({ length: 11 }, (_, index) => ({ ...structuredClone(question), id: `q${index}` }));
  const options = quiz.questions[10].options;
  options[0].text = "ĐÚNG";
  options[1].text = "\u00a0đúng ";
  const fields = validateQuizFields(quiz);
  assert.deepEqual(fields, {
    "questions[10].options[0].text": DUPLICATE_CHOICE,
    "questions[10].options[1].text": DUPLICATE_CHOICE,
  });
  assert.equal(quizQuestionIndex(Object.keys(fields)[0]), 10);
  options[1].text = "Sai";
  assert.deepEqual(validateQuizFields(quiz), {});
});

test("quiz validates points, maximum content lengths and choice counts at the boundaries", () => {
  const quiz = { ...fixture(), title: "t".repeat(100), description: "d".repeat(1000) };
  const question = quiz.questions[0];
  question.prompt = "q".repeat(2000);
  question.explanation = "e".repeat(2000);
  question.options = Array.from({ length: 6 }, (_, index) => ({ id: String(index), text: String(index).repeat(500) }));
  question.correctOptionId = "0";
  for (const points of [1, 20]) {
    question.points = points;
    assert.deepEqual(validateQuizFields(quiz), {});
  }
  for (const points of [0, 1.5, 21, ""]) {
    question.points = points;
    assert.ok(validateQuizFields(quiz)["questions[0].points"]);
  }
  question.points = 1;
  question.options.push({ id: "6", text: "Six" });
  assert.ok(validateQuizFields(quiz)["questions[0].options"]);
  question.options.length = 1;
  assert.ok(validateQuizFields(quiz)["questions[0].options"]);
  question.options.push({ id: "1", text: "a".repeat(501) });
  question.prompt += "q";
  question.explanation += "e";
  quiz.title += "t";
  quiz.description += "d";
  assert.deepEqual(Object.keys(validateQuizFields(quiz)), [
    "title", "description", "questions[0].prompt", "questions[0].options[1].text", "questions[0].explanation",
  ]);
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
