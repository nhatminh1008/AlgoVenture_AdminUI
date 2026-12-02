export function lessonNameError(name, text = (vi) => vi) {
  if (typeof name !== "string" || !name.trim()) {
    return text("Vui lòng nhập tên bài học; không được chỉ nhập khoảng trắng.",
      "Enter a lesson name; spaces alone are not allowed.");
  }
  if (name.length > 100) {
    return text("Tên bài học không được vượt quá 100 ký tự.", "Lesson names must not exceed 100 characters.");
  }
  return "";
}
