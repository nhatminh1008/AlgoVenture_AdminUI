export const sortingLessons = new Set(["bubble", "selection", "insertion", "merge", "quick"]);

export function startingOrderError(input, policy) {
  if (!input?.length || !policy) return "";
  const ascending = input.every((value, index) => index === 0 || input[index - 1] <= value);
  const descending = input.every((value, index) => index === 0 || input[index - 1] >= value);
  if (policy === "ascending" && ascending)
    return "Dãy đã được sắp xếp tăng dần. Hãy đổi thứ tự các số hoặc để trống.";
  if (policy === "descending" && descending)
    return "Dãy đã được sắp xếp giảm dần. Hãy đổi thứ tự các số hoặc để trống.";
  if (policy === "random" && (ascending || descending))
    return "Dãy đã được sắp xếp theo một chiều. Hãy xáo trộn các số hoặc để trống.";
  return "";
}

export function startingOrderFieldErrors(fields) {
  return Object.fromEntries([...sortingLessons].flatMap((id) => {
    const message = fields?.[`algorithmConfigs.${id}.input`];
    return message ? [[id, message]] : [];
  }));
}
