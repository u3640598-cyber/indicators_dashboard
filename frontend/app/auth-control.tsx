"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  loginLocalUser,
  logoutLocalUser,
  localUserCount,
  registerLocalUser,
  MAX_LOCAL_USERS,
  type PublicUser,
} from "./auth-store";

type AuthMode = "login" | "register";

export default function AuthControl({ user, onUserChange }: {
  user: PublicUser | null;
  onUserChange: (user: PublicUser | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [userCount, setUserCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    setUserCount(localUserCount());
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openModal(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    setPassword("");
    setConfirmPassword("");
    setUserCount(localUserCount());
    setOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (mode === "register" && password !== confirmPassword) {
      setError("两次输入的密码不一致。");
      return;
    }
    setBusy(true);
    try {
      const signedIn = mode === "register"
        ? await registerLocalUser({ name, email, password })
        : await loginLocalUser({ email, password });
      onUserChange(signedIn);
      setOpen(false);
      setPassword("");
      setConfirmPassword("");
      setName("");
      setEmail("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  function handleLogout() {
    logoutLocalUser();
    onUserChange(null);
    setOpen(false);
  }

  if (user) {
    return (
      <div className="auth-signed-in" title={`${user.name} · ${user.email}（本地账号，仅当前浏览器）`}>
        <span className="auth-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="auth-name">{user.name}</span>
        <button type="button" className="auth-logout" onClick={handleLogout}>退出</button>
      </div>
    );
  }

  return (
    <>
      <button type="button" className="auth-login-button" onClick={() => openModal("login")}>
        登录 <span>/</span> 注册
      </button>

      {open && (
        <div className="modal-backdrop auth-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div className="modal-card auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
            <div className="auth-modal-head">
              <div>
                <div className="section-kicker">ACCOUNT <span>/</span> LOCAL DEMO AUTH</div>
                <h2 id="auth-modal-title">{mode === "login" ? "登录本地账号" : "注册本地账号"}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="关闭登录窗口" onClick={() => setOpen(false)}>×</button>
            </div>

            <div className="auth-mode-tabs" role="tablist" aria-label="登录或注册">
              <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>登录</button>
              <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>注册</button>
            </div>

            <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
              {mode === "register" && (
                <label className="form-field">
                  <span>显示名称</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="例如 Austin"
                    autoComplete="name"
                  />
                </label>
              )}
              <label className="form-field">
                <span>邮箱</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  spellCheck={false}
                />
              </label>
              <label className="form-field">
                <span>密码</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="至少 6 位（本地演示）"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </label>
              {mode === "register" && (
                <label className="form-field">
                  <span>确认密码</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="再次输入密码"
                    autoComplete="new-password"
                  />
                </label>
              )}

              {error && <div className="auth-error" role="alert">{error}</div>}

              <div className="auth-warning" role="note">
                <strong>本地演示说明：</strong>账号、密码哈希、登录状态与个人 Filter 只保存在当前浏览器的 localStorage，不会上传或同步到其他电脑。无需填写真实敏感密码，也不要在此存放私人资料或重要 API Key；正式使用前必须改用真实认证/后端（见 README「登录与安全说明」）。
              </div>

              <div className="auth-form-foot">
                <span className="auth-account-count">当前浏览器本地账号 {userCount} / {MAX_LOCAL_USERS}</span>
                <div className="auth-form-actions">
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setOpen(false)}>取消</button>
                  <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
                    {busy ? "处理中…" : mode === "login" ? "登录" : "注册并登录"}
                  </button>
                </div>
              </div>
            </form>

            <button type="button" className="auth-switch-link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
              {mode === "login" ? "还没有本地账号？去注册" : "已有本地账号？去登录"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
