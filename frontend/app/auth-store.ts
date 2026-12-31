/**
 * Front-end-only demo accounts for GitHub Pages (no server).
 *
 * IMPORTANT: this is NOT production authentication. Accounts, password hashes,
 * sessions and user preferences live in this browser's localStorage only.
 * There is no cross-device sync, no email verification, and anyone with access
 * to this browser/devtools can inspect or alter the stored data. See README
 * "登录与安全说明" before using this with private or paid data.
 */

export const AUTH_USERS_KEY = "panel.auth.users.v1";
export const AUTH_SESSION_KEY = "panel.auth.session.v1";
export const SOCIAL_FILTERS_BASE_KEY = "panel.social-filters.v1";
export const MAX_LOCAL_USERS = 50;

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
};

export type SocialFilterState = {
  account: string;
  product: string;
  stance: string;
  horizon: string;
};

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const store = storage();
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  const store = storage();
  if (!store) throw new Error("当前浏览器环境不支持 localStorage，无法保存本地账号。");
  store.setItem(key, JSON.stringify(value));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

function readUsers(): StoredUser[] {
  const parsed = readJson<unknown>(AUTH_USERS_KEY, []);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is StoredUser =>
      Boolean(item) && typeof item === "object" && typeof (item as StoredUser).id === "string" &&
      typeof (item as StoredUser).email === "string" && typeof (item as StoredUser).passwordHash === "string")
    : [];
}

function toPublicUser(user: StoredUser): PublicUser {
  return { id: user.id, name: user.name, email: user.email };
}

function readSessionUserId(): string | null {
  const session = readJson<{ userId?: unknown }>(AUTH_SESSION_KEY, {});
  return typeof session.userId === "string" && session.userId ? session.userId : null;
}

/** Storage scope: logged out -> original key (guest); logged in -> key:<userId>. */
export function scopedStorageKey(baseKey: string): string {
  const userId = readSessionUserId();
  return userId ? `${baseKey}:${userId}` : baseKey;
}

export function readCurrentUser(): PublicUser | null {
  const userId = readSessionUserId();
  if (!userId) return null;
  const user = readUsers().find((candidate) => candidate.id === userId);
  if (!user) {
    try {
      storage()?.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  return toPublicUser(user);
}

function randomHex(bytes = 16): string {
  const buffer = new Uint8Array(bytes);
  if (typeof crypto === "undefined" || typeof crypto.getRandomValues !== "function") {
    throw new Error("当前浏览器不支持安全随机数，无法创建本地账号。");
  }
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("当前浏览器环境不支持 Web Crypto，无法进行本地密码哈希。");
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: encoder.encode(salt), iterations: 120_000, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  return toHex(bits);
}

function validateRegistration(name: string, email: string, password: string): void {
  if (name.trim().length < 2) throw new Error("显示名称至少需要 2 个字符。");
  if (!validateEmail(email)) throw new Error("请输入有效的邮箱地址。");
  if (password.length < 6) throw new Error("密码至少需要 6 位（本地演示账号）。");
}

export async function registerLocalUser(input: { name: string; email: string; password: string }): Promise<PublicUser> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  validateRegistration(name, email, input.password);
  const users = readUsers();
  if (users.length >= MAX_LOCAL_USERS) {
    throw new Error(`本地演示账号已达到上限 ${MAX_LOCAL_USERS} 个（仅当前浏览器）。如需多人正式使用，请改用真实后端登录。`);
  }
  if (users.some((user) => normalizeEmail(user.email) === email)) {
    throw new Error("该邮箱已在当前浏览器注册，请直接登录。");
  }
  const salt = randomHex(16);
  const newUser: StoredUser = {
    id: `u-${Date.now()}-${randomHex(4)}`,
    name,
    email,
    salt,
    passwordHash: await hashPassword(input.password, salt),
    createdAt: new Date().toISOString(),
  };
  writeJson(AUTH_USERS_KEY, [...users, newUser]);
  writeJson(AUTH_SESSION_KEY, { userId: newUser.id, signedInAt: new Date().toISOString() });
  return toPublicUser(newUser);
}

export async function loginLocalUser(input: { email: string; password: string }): Promise<PublicUser> {
  const email = normalizeEmail(input.email);
  if (!validateEmail(email)) throw new Error("请输入有效的邮箱地址。");
  const user = readUsers().find((candidate) => normalizeEmail(candidate.email) === email);
  if (!user) throw new Error("当前浏览器没有找到这个邮箱的本地账号，请先注册。");
  const candidateHash = await hashPassword(input.password, user.salt);
  if (candidateHash !== user.passwordHash) throw new Error("密码不正确。");
  writeJson(AUTH_SESSION_KEY, { userId: user.id, signedInAt: new Date().toISOString() });
  return toPublicUser(user);
}

export function logoutLocalUser(): void {
  try {
    storage()?.removeItem(AUTH_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function localUserCount(): number {
  return readUsers().length;
}

export function readSocialFilters(): SocialFilterState | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(scopedStorageKey(SOCIAL_FILTERS_BASE_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SocialFilterState>;
    return {
      account: typeof parsed.account === "string" ? parsed.account : "all",
      product: typeof parsed.product === "string" ? parsed.product : "all",
      stance: typeof parsed.stance === "string" ? parsed.stance : "all",
      horizon: typeof parsed.horizon === "string" ? parsed.horizon : "all",
    };
  } catch {
    return null;
  }
}

export function saveSocialFilters(filters: SocialFilterState): void {
  try {
    writeJson(scopedStorageKey(SOCIAL_FILTERS_BASE_KEY), filters);
  } catch {
    // localStorage may be unavailable; current in-memory filter still works.
  }
}
