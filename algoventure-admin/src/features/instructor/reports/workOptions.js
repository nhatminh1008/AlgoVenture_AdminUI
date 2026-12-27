export function workOptions(works, classNames) {
  const groups = new Map();
  const options = works.map((work) => {
    const key = JSON.stringify([work.title, work.classId, work.due || ""]);
    const option = { work, classroom: classNames.get(work.classId) };
    const group = groups.get(key) ?? [];
    group.push(option);
    groups.set(key, group);
    return option;
  });
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const times = new Set(group.map(({ work }) => Date.parse(work.createdAt)));
    if (!times.has(NaN) && times.size === group.length) {
      group.sort((a, b) => Date.parse(a.work.createdAt) - Date.parse(b.work.createdAt))
        .forEach((option, index) => { option.occurrence = index + 1; });
    } else {
      // Missing or identical timestamps cannot establish a delivery order.
      const prefixes = new Set(group.map(({ work }) => work.id.slice(0, 8)));
      for (const option of group) {
        option.deliveryId = prefixes.size === group.length ? option.work.id.slice(0, 8) : option.work.id;
      }
    }
  }
  return options;
}
