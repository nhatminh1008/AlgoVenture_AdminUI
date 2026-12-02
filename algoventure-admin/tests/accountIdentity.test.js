import test from "node:test";
import assert from "node:assert/strict";
import { createUser } from "../src/features/admin/users/userService.js";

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
