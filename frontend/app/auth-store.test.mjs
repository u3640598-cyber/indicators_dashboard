import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  MAX_LOCAL_USERS,
  loginLocalUser,
  logoutLocalUser,
  readCurrentUser,
  readSocialFilters,
  registerLocalUser,
  saveSocialFilters,
} from "./auth-store.ts";

class MemoryStorage {
  map = new Map();
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}

test("local demo auth registers, logs in, scopes filters per user and logs out", async () => {
  assert.equal(MAX_LOCAL_USERS, 50);
  const storage = new MemoryStorage();
  globalThis.window = { localStorage: storage };
  try {
    assert.equal(readCurrentUser(), null);
    const user = await registerLocalUser({ name: "Austin", email: "Austin@Example.com", password: "secret123" });
    assert.equal(user.email, "austin@example.com");
    assert.equal(readCurrentUser()?.id, user.id);
    await assert.rejects(() => registerLocalUser({ name: "Other", email: "austin@example.com", password: "secret123" }), /已.*注册/);
    await assert.rejects(() => registerLocalUser({ name: "Other", email: "other@example.com", password: "123" }), /至少/);
    assert.ok(storage.getItem("panel.auth.users.v1").includes("passwordHash"));
    assert.ok(!storage.getItem("panel.auth.users.v1").includes("secret123"));
    saveSocialFilters({ account: "honghao", product: "S&P 500", stance: "Bull", horizon: "Long term" });
    assert.deepEqual(readSocialFilters(), { account: "honghao", product: "S&P 500", stance: "Bull", horizon: "Long term" });
    logoutLocalUser();
    assert.equal(readCurrentUser(), null);
    assert.equal(readSocialFilters(), null);
    saveSocialFilters({ account: "all", product: "Gold", stance: "Bear", horizon: "Short term" });
    await assert.rejects(() => loginLocalUser({ email: "austin@example.com", password: "wrong-pass" }), /密码不正确/);
    const loggedIn = await loginLocalUser({ email: "AUSTIN@example.com", password: "secret123" });
    assert.equal(loggedIn.id, user.id);
    assert.deepEqual(readSocialFilters(), { account: "honghao", product: "S&P 500", stance: "Bull", horizon: "Long term" });
    logoutLocalUser();
    assert.deepEqual(readSocialFilters(), { account: "all", product: "Gold", stance: "Bear", horizon: "Short term" });
  } finally {
    delete globalThis.window;
  }
});
