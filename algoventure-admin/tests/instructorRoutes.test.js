import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToReadableStream } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";

test("mixed collection editors show a timer per selected level, while manual and single operation games use one timer", async t => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { default: ChallengeLessonConfig } =
    await server.ssrLoadModule("/src/features/instructor/assignments/ChallengeLessonConfig.jsx");
  async function editor(id, config, delivered = false) {
    const stream = await renderToReadableStream(h(ChallengeLessonConfig, { id, name: id, config, delivered, disabled: delivered }));
    return (await new Response(stream).text()).replaceAll("<!-- -->", "");
  }
  for (const id of ["stack-mixed", "queue-mixed"]) {
    const markup = await editor(id, { stages: [{ stage: 3 }, { stage: 1, timeLimitSeconds: 120 }] });
    assert.equal(markup.match(/type="checkbox"/g)?.length, 3);
    assert.match(markup, /Dễ \(giây\)[^>]*value="120"/);
    assert.match(markup, /Khó \(giây\)[^>]*value="300"/);
    assert.match(markup, /Dễ → Khó/);
  }
  for (const markup of [await editor("bubble", { input: [3, 1, 2] }), await editor("stack-push", {})]) {
    assert.doesNotMatch(markup, /type="checkbox"|Độ khó/);
    assert.equal(markup.match(/type="number"/g)?.length, 1);
  }
  const makeup = await editor("bubble", { stages: [{ stage: 3, timeLimitSeconds: 95 }] }, true);
  assert.equal(makeup.match(/type="checkbox"/g)?.length, 1);
  assert.match(makeup, /Khó \(giây\)[^>]*value="95"/);
  assert.doesNotMatch(makeup, /Dễ|Vừa/);
  const legacy = await editor("matrix-bfs", { difficulty: "hard", timeLimitSeconds: 95 }, true);
  assert.equal(legacy.match(/type="checkbox"/g)?.length, 1);
  assert.match(legacy, /Khó \(giây\)[^>]*value="95"/);
  assert.equal((await editor("linked-list", {}, true)).match(/type="checkbox"/g)?.length, 3);
});

test("instructor deep links render their lazy routes with class and search filters", async t => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "instructor-fixture",
      load(id) {
        if (id.endsWith("/instructor/reports/useGradebook.js")) return `
          export const book = { works: [], students: [] };
          export const useGradebook = () => ({ data: book, loading: false });
        `;
        if (id.endsWith("/shared/hooks/useApiDataWithErrorToast.js")) return `
          export const workspace = {};
          export const roster = {};
          export const useApiDataWithErrorToast = (load, initial) =>
            ({ data: ["getInstructorState", "getClassroomState"].includes(load.name) ? workspace
              : load.name === "classroomRoster" ? roster : initial });
        `;
      },
    }],
  });
  globalThis.window = { history: { state: {} } };
  t.after(async () => { delete globalThis.window; await server.close(); });
  const { default: InstructorRoutes } = await server.ssrLoadModule("/src/routes/InstructorRoutes.jsx");
  const { AuthSessionContext } = await server.ssrLoadModule("/src/auth/AuthSessionContext.js");
  const { book } = await server.ssrLoadModule("/src/features/instructor/reports/useGradebook.js");
  const { workspace, roster } = await server.ssrLoadModule("/src/shared/hooks/useApiDataWithErrorToast.js");
  Object.assign(workspace, {
    topics: [], quizzes: [], classes: [{ id: "a", name: "Data Structures", level: "basic" }, { id: "b", name: "Graphs" }],
    students: ["a", "b"].map(id => ({ id, userId: "user-" + id, classId: id, name: id, email: id + "@example.test" })),
    assignments: [{ id: "work", classId: "a", title: "Stack practice", status: "Active", lessonIds: [] }],
    assignmentTemplates: Array.from({ length: 11 }, (_, id) => ({ id, title: "Cây " + id, algorithmIds: [] })),
  });
  const user = { id: "teacher", name: "Instructor", role: "instructor" };
  async function visit(path) {
    const stream = await renderToReadableStream(h(AuthSessionContext.Provider, { value: { user } },
      h(MemoryRouter, { initialEntries: ["/instructor/" + path] },
        h(Routes, null, h(Route, { path: "/instructor/*", element: h(InstructorRoutes) })))));
    await stream.allReady;
    return new Response(stream).text();
  }
  assert.match(await visit("classes"), /Data Structures/);
  assert.match(await visit("classes/a?tab=students"), /a@example.test/);
  // The cached directory still says An is enrolled. The class API observed her departure.
  Object.assign(roster, {
    classId: "a", students: [], departures: [{ userId: "user-a", name: "An", email: "a@example.test" }],
  });
  const former = (await visit("classes/a?tab=students")).replaceAll("<!-- -->", "");
  assert.match(former, /0  ?sinh viên/);
  assert.equal(former.match(/a@example\.test/g)?.length, 1);
  assert.match(former, /Cho phép vào lại/);
  assert.doesNotMatch(former, /Loại khỏi lớp/);
  roster.departures[0].removed = true;
  const removed = await visit("classes/a?tab=students");
  assert.match(removed, /Đã loại vĩnh viễn/);
  assert.doesNotMatch(removed, /Cho phép vào lại|Loại khỏi lớp/);
  roster.lockedAt = "2029-01-01";
  const locked = await visit("classes/a?tab=students");
  assert.match(locked, /Đang khóa kỹ thuật/);
  assert.doesNotMatch(locked, /Khôi phục lớp|Cấp mã|Lưu trữ lớp/);
  delete roster.classId;
  Object.assign(workspace.students[0], {
    nextDue: "2027-01-15",
    nextQuizDueAt: "2027-01-15T15:00:00Z", nextQuizPreciseDeadline: true,
    nextGameDueAt: "2027-01-20T17:00:00Z", nextGamePreciseDeadline: false,
  });
  const page = await visit("progress?classId=a");
  assert.match(page, /Stack practice/);
  assert.match(page, /a@example.test/);
  assert.doesNotMatch(page, /b@example.test/);
  assert.match(page, /Hết ngày 20\/01\/2027/);
  assert.doesNotMatch(page, /15\/01\/2027|22:00/);
  const quizPage = await visit("progress?classId=a&tab=quizzes");
  assert.match(quizPage, /15\/01\/2027 · 22:00/);
  assert.doesNotMatch(quizPage, /20\/01\/2027/);
  workspace.students[0].nextQuizDueAt = "2027-01-15T17:00:00Z";
  assert.match(await visit("progress?classId=a&tab=quizzes"), /16\/01\/2027 · 00:00/);
  workspace.students[0].nextQuizDueAt = null;
  assert.doesNotMatch(await visit("progress?classId=a&tab=quizzes"), /\/01\/2027/);
  assert.match(await visit("progress?classId=missing"), /Không tìm thấy lớp bạn phụ trách/);
  assert.match(await visit("classes/a/students/a/assignments/work"), /Đang tải kết quả/);
  assert.match(await visit("classes/a/assign?q=CÂY&page=1"), /Cây 10/);
  assert.match(await visit("challenges?q=missing"), /Không tìm thấy bộ thử thách phù hợp/);
  assert.match(await visit("quizzes"), /Chưa có bộ câu hỏi/);
  Object.assign(book, {
    classId: "a", canExport: false,
    students: [{ userId: "user-a", name: "An", email: "a@example.test", quizAverage: null, practiceAverage: 0,
      results: [{ id: "work", score: 0, completed: true, reason: "DEVICE_CHANGED", missingScore: true,
        dueAt: "2029-01-15T17:00:00Z", preciseDeadline: true,
        submittedAt:"2029-01-02T01:23:00Z", passed: { bubble:[1] }, best: { bubble:{ 1:0 } } }] }],
    works: [{id:"work", kind:"practice", title:"Stack practice", status:"Active", canClose:false, dueAt:"2029-01-02T03:04:00Z",
      recipientUserIds:["user-a"], stages:{ bubble:[1,3] }, blocker:"Còn lượt thay thế có hiệu lực."}],
  });
  book.works.push({ ...book.works[0], id: "independent-delivery-two", dueAt: "2029-01-02T08:15:00Z" });
  const manage = "classes/a?tab=gradebook&workId=work";
  Object.assign(roster, { classId: "a", lockedAt: null, students: [], departures: [] });
  const gradebook = await visit(manage);
  assert.match(gradebook.replaceAll("<!-- -->", ""), /1  ?sinh viên/);
  assert.match(gradebook.replaceAll("<!-- -->", ""), /Sĩ số\s+·\s+1/);
  delete roster.classId;
  assert.match(gradebook, /1\/1 · 100%/);
  assert.match(gradebook, /Tự nộp do đổi thiết bị/);
  assert.match(gradebook, /Đã nộp, mất dữ liệu điểm/);
  assert.match(gradebook, /16\/01\/2029 · 00:00/);
  assert.match(gradebook, /Còn lượt thay thế có hiệu lực/);
  assert.match(gradebook, /Giao bổ sung/);
  assert.match(gradebook, /Nộp lúc \(UTC\+7\)/);
  assert.match(gradebook, /08:23/);
  assert.match(gradebook, /10:04/);
  assert.match(gradebook, /15:15/);
  assert.match(gradebook.replaceAll("<!-- -->", ""), /#very-two/);
  assert.doesNotMatch(gradebook, /Đóng bài/);
  assert.match(await visit(manage + "&action=close"), /không còn khả dụng/);
  book.works[0].canClose = true;
  const confirmation = (await visit(manage + "&action=close")).replaceAll("<!-- -->", "");
  assert.match(confirmation, /Lý do \*/);
  assert.match(confirmation, /Mã đợt · #work · Hạn chung \(UTC\+7\) · [^<]*10:04/);
  book.works.pop();
  assert.match(await visit(manage + "&action=replacement"), /Chặng 3/);
  assert.match(await visit(manage + "&action=replacement"), /Chưa có sinh viên đủ điều kiện/);
  const reviewing = (await visit(manage + "&action=incident")).replaceAll("<!-- -->", "");
  assert.match(reviewing, /Bắt đầu xác minh/);
  assert.doesNotMatch(reviewing, /type="date"/);
  const result = book.students[0].results[0];
  Object.assign(result, { incidentStatus: "VERIFYING" });
  const confirming = (await visit(manage + "&action=incident")).replaceAll("<!-- -->", "");
  assert.match(confirming, /Xác nhận sự cố không thể khôi phục/);
  assert.match(confirming, /Chặng 3/);
  assert.doesNotMatch(confirming, /Kết luận mất kết quả cuối kỳ/);
  Object.assign(result, { incidentStatus: "CONFIRMED", incidentStages: { bubble: [3] } });
  Object.assign(book.works[0], { dueAt: "2020-01-01T17:00:00Z", runningAttemptCount: 1 });
  const replacement = (await visit(manage + "&action=replacement")).replaceAll("<!-- -->", "");
  assert.match(replacement, /Hạn hiện tại không còn hiệu lực/);
  assert.match(replacement, /type="date"[^>]*required/);
  assert.match(replacement, /Chặng đã xác nhận có sự cố/);
  assert.doesNotMatch(replacement, /Hạn hoàn thành \(tùy chọn\)/);
  Object.assign(result, { canPlay: false, replacement: true, dueAt: "2099-01-15T17:00:00Z" });
  assert.match(await visit(manage + "&action=replacement"), /Chưa có sinh viên đủ điều kiện/);
  Object.assign(result, { canPlay: true, replacementStages: { bubble: [1] } });
  const addedCell = (await visit(manage + "&action=replacement")).replaceAll("<!-- -->", "");
  assert.match(addedCell, /Đã cấp lượt thay thế.*Chặng 1/);
  assert.doesNotMatch(addedCell, /Chưa có sinh viên đủ điều kiện/);
  result.replacementStages = { bubble: [3] };
  assert.match(await visit(manage + "&action=replacement"), /trùng với lượt thay thế/);
  delete result.replacementStages;
  result.canPlay = false;
  result.dueAt = book.works[0].dueAt;
  const renewed = await visit(manage + "&action=replacement");
  assert.doesNotMatch(renewed, /Chưa có sinh viên đủ điều kiện/);
  assert.match(renewed, /type="date"[^>]*required/);
  delete result.replacement;
  delete result.canPlay;
  const unresolved = await visit("export?classId=a");
  assert.match(unresolved, /Cần xử lý sự cố trước khi xuất/);
  book.works.push({ ...book.works[0], id: "makeup-abc", title: "Makeup quiz", parentId: "work", makeupReason: "Sự cố đăng nhập" });
  const cancel = (await visit(manage + "&action=cancel")).replaceAll("<!-- -->", "");
  assert.match(cancel, /Phạm vi ảnh hưởng/);
  assert.match(cancel, /Số đợt · 2/);
  assert.match(cancel, /Lượt sẽ dừng · 2/);
  assert.match(cancel, /Người nhận · 1/);
  assert.match(cancel, /Đợt bù · Makeup quiz/);
  const linked = await visit("classes/a?tab=gradebook&workId=makeup-abc");
  assert.match(linked, /Lỗi hệ thống, cần làm bù/);
  assert.match(linked, /Sự cố đăng nhập/);
  assert.doesNotMatch(linked, /Giao bổ sung/);
  assert.match(await visit("classes/a?tab=gradebook&workId=makeup-abc&action=cancel"), /chặng tiên quyết/);
  book.works.pop();
  Object.assign(book.works[0], { kind: "quiz", status: "Closed" });
  const reviewNeeded = await visit(manage + "&action=incident");
  assert.match(reviewNeeded, /biên nhận cũ/);
  assert.match(reviewNeeded, /Kết luận mất kết quả cuối kỳ/);
  Object.assign(book.works[0], { kind: "practice", status: "Active" });
  Object.assign(result, { incidentStatus: "RESOLVED" });
  assert.match(await visit("classes/a?tab=students"), /Loại khỏi lớp/);
  assert.doesNotMatch(await visit("export"), /Chốt và xuất CSV/);
  book.works[0].status = "Closed";
  book.works[0].canClose = false;
  assert.match(await visit(manage), /Tạo đợt bù/);
  book.exportedAt = workspace.classes[0].exportedAt = "2029-01-02T03:04:05Z";
  const final = await visit(manage);
  assert.match(final, /Hủy bài/);
  assert.doesNotMatch(final, /Tạo đợt bù|Gia hạn|Giao bổ sung|Đóng bài/);
  assert.match(await visit("export?classId=a"), /Tải bản đã xuất/);
  assert.match(await visit("classes/a/assign"), /không còn nhận bài mới/);
  workspace.classes[0].archivedAt = book.exportedAt;
  const archived = await visit("classes/a?tab=students");
  assert.match(archived, /Khôi phục lớp/);
  assert.doesNotMatch(archived, /Loại khỏi lớp|Liên hệ quản trị viên/);
  book.works.push({ id: "archived-quiz", status: "Closed", kind: "quiz", title: "Final quiz",
    archivedAt: book.exportedAt, answersPublished: true, recipientUserIds: [] });
  const quizRoute = "classes/a?tab=gradebook&workId=archived-quiz";
  const openAnswers = await visit(quizRoute);
  assert.match(openAnswers, /Thu hồi đáp án/);
  assert.doesNotMatch(openAnswers, /Công bố đáp án|Giao bổ sung|Tạo đợt bù|Khôi phục bài|Hủy bài/);
  book.works.at(-1).answersPublished = false;
  assert.match(await visit(quizRoute), /Công bố đáp án/);
  assert.doesNotMatch(await visit(quizRoute), /Thu hồi đáp án/);
  workspace.classes[0].lockedAt = book.exportedAt;
  assert.doesNotMatch(await visit(quizRoute), /Công bố đáp án|Thu hồi đáp án/);
  assert.doesNotMatch(await visit("classes/a?tab=students"), /Loại khỏi lớp|Khôi phục lớp/);
  assert.doesNotMatch(await visit(manage), /Hủy bài/);
});
