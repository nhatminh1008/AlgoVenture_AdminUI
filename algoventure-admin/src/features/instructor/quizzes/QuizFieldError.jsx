import { useText } from "../../../preferences/preferencesContext";
import { quizFieldErrorId } from "./quizValidation";

export default function QuizFieldError({ field, error }) {
  const text = useText();
  return <span id={quizFieldErrorId(field)} aria-live="polite"
    className="quiz-field-error block text-sm not-empty:mt-1">{error && text(error)}</span>;
}
