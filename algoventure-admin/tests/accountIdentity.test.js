import test from "node:test";
import assert from "node:assert/strict";
import { createUser, listUsers } from "../src/features/admin/users/userService.js";

test("account list requests one server page with an optional search and role", async (t) => {
  const paths = [];
  const page = { items: [{ id: "u1" }], page: 2, size: 10, total: 21, totalPages: 3 };
  t.mock.method(globalThis, "fetch", async path => {
    paths.push(path);
    return Response.json(page);
  });
  await listUsers(0, " ", "all");
  assert.deepEqual(await listUsers(2, "  An + Tú  ", "instructor"), page);
  assert.deepEqual(paths, [
    "/api/admin/users?page=0&size=10",
    "/api/admin/users?page=2&size=10&q=An+%2B+T%C3%BA&role=instructor",
  ]);
});

test("legacy account arrays still support search and role filters before paging", async t => {
  const users = Array.from({ length: 13 }, (_, index) => ({
    id: index, name: "Bình", email: "b@example.test", username: index === 12 ? null : "An",
    role: index === 0 ? "learner" : "instructor",
  }));
  t.mock.method(globalThis, "fetch", async () => Response.json(users));
  assert.deepEqual(await listUsers(1, " AN ", "instructor"), {
    items: [users[11]], page: 1, size: 10, total: 11, totalPages: 2,
  });
  assert.equal((await listUsers(0, "BÌNH")).total, 13);
  assert.equal((await listUsers(0, "", "admin")).totalPages, 0);
});

for (const username of [undefined, "", " Demo_User "]) {
  test(`account creation preserves optional username (${username ?? "omitted"})`, async (t) => {
    const bodies = [];
    t.mock.method(globalThis, "fetch", async (path, options) => {
      if (path === "/api/auth/csrf") return Response.json({headerName: "X-XSRF-TOKEN", token: "qa"});
      assert.equal(path, "/api/admin/users");
      bodies.push(JSON.parse(options.body));
      return Response.json({id: "qa"});
    });
    await createUser({email: " qa@example.test ", username, name: " QA ", password: "Fixture@12345", role: "learner", status: "Suspended"});
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].email, "qa@example.test");
    assert.equal(bodies[0].username, username?.trim() || undefined);
    assert.equal(Object.hasOwn(bodies[0], "status"), false);
  });
}
