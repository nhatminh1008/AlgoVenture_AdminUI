function deliveryCodes(ids) {
  const unique = new Set(ids.map(id => id.slice(0, 8))).size === ids.length;
  return ids.map(id => [id, unique ? id.slice(0, 8) : id]);
}

// The compact student table has no deadline column. Disambiguate repeated titles
// across the full report, including deliveries on different pages or dates.
export function duplicateDeliveryCodes(assignments) {
  const titles = new Map();
  const codes = new Map();
  for (const { id, title } of assignments) {
    if (!titles.has(title)) titles.set(title, []);
    titles.get(title).push(id);
  }
  for (const ids of titles.values()) {
    if (ids.length < 2) continue;
    for (const [id, code] of deliveryCodes(ids)) codes.set(id, code);
  }
  return codes;
}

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
      const codes = new Map(deliveryCodes(group.map(({ work }) => work.id)));
      for (const option of group) option.deliveryId = codes.get(option.work.id);
    }
  }
  return options;
}
