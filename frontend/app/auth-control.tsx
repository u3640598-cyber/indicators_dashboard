"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { normalizeEmail, validateEmail, type PublicUser } from "./auth-store";
import { getSupabase } from "./supabase-client";
import { setScopedUserId } from "./storage-scope";
import { hydrateCloudPreferences, clearCloudPreferences } from "./cloud-prefs";

type AuthMode = "login" | "register";

function toPublicUser(user: User): PublicUser {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metadataName = typeof metadata.full_name === "string"
    ? metadata.full_name
    : typeof metadata.name === "string" ? metadata.name : "";
  return {
    id: user.id,
    name: metadataName.trim() || user.email?.split("@")[0] || "用户",
    email: user.email ?? "",
  };
}

function authErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) return "邮箱或密码不正确。";
  if (lower.includes("email not confirmed")) return "邮箱尚未确认，请先打开注册确认邮件完成验证，然后回来登录。";
  if (lower.includes("user already registered") || lower.includes("already been registered")) return "该邮箱已注册，请直接登录。";
  if (lower.includes("rate limit") || lower.includes("too many")) return "操作过于频繁，请稍后再试。";
  if (lower.includes("password should be") || lower.includes("password is too short")) return "密码长度不足，至少需要 6 位。";
  if (lower.includes("unable to validate email")) return "邮箱格式不正确。";
  return message || "操作失败，请稍后重试。";
}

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
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    let active = true;

    function applyUser(next: User | null, hydrate: boolean) {
      if (!active) return;
      if (next) {
        setScopedUserId(next.id);
        if (hydrate) {
          hydrateCloudPreferences(next.user_metadata);
          lastUserIdRef.current = next.id;
        }
        onUserChange(toPublicUser(next));
      } else {
        setScopedUserId(null);
        clearCloudPreferences();
        lastUserIdRef.current = null;
        onUserChange(null);
      }
    }

    void (async () => {
      const { data: { session } } = await client.auth.getSession();
      if (!active) return;
      applyUser(session?.user ?? null, true);
    })();

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const next = session?.user ?? null;
      if (event === "SIGNED_OUT" || !next) {
        applyUser(null, false);
        return;
      }
      const isNewUser = lastUserIdRef.current !== next.id;
      applyUser(next, isNewUser || event === "SIGNED_IN");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [onUserChange]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openModal(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    setInfo("");
    setPassword("");
    setConfirmPassword("");
    setOpen(true);
  }

  function chooseMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    if (nextMode === "register") setInfo("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const client = getSupabase();
    if (!client) {
      setError("当前浏览器无法初始化 Supabase 客户端。");
      return;
    }

    if (mode === "register") {
      if (name.trim().length < 2) {
        setError("显示名称至少需要 2 个字符。");
        return;
      }
      if (!validateEmail(email)) {
        setError("请输入有效的邮箱地址。");
        return;
      }
      if (password.length < 6) {
        setError("密码至少需要 6 位。");
        return;
      }
      if (password !== confirmPassword) {
        setError("两次输入的密码不一致。");
        return;
      }
      setBusy(true);
      try {
        const { data, error: signUpError } = await client.auth.signUp({
          email: normalizeEmail(email),
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (signUpError) throw signUpError;
        if (data.session && data.user) {
          setScopedUserId(data.user.id);
          hydrateCloudPreferences(data.user.user_metadata);
          lastUserIdRef.current = data.user.id;
          onUserChange(toPublicUser(data.user));
          setOpen(false);
          setPassword("");
          setConfirmPassword("");
          setInfo("");
        } else {
          setMode("login");
          setPassword("");
          setConfirmPassword("");
          setInfo("注册成功！请打开邮箱完成确认（点击确认链接），然后回到这里用邮箱和密码登录。");
        }
      } catch (caught) {
        setError(authErrorMessage(caught instanceof Error ? caught.message : String(caught)));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!validateEmail(email)) {
      setError("请输入有效的邮箱地址。");
      return;
    }
    setBusy(true);
    try {
      const { data, error: signInError } = await client.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (signInError) throw signInError;
      if (data.user) {
        setScopedUserId(data.user.id);
        hydrateCloudPreferences(data.user.user_metadata);
        lastUserIdRef.current = data.user.id;
        onUserChange(toPublicUser(data.user));
      }
      setOpen(false);
      setPassword("");
      setConfirmPassword("");
      setInfo("");
    } catch (caught) {
      setError(authErrorMessage(caught instanceof Error ? caught.message : String(caught)));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    const client = getSupabase();
    try {
      await client?.auth.signOut();
    } catch {
      // sign out locally even if network is unavailable
    }
    setScopedUserId(null);
    clearCloudPreferences();
    lastUserIdRef.current = null;
    onUserChange(null);
    setOpen(false);
    setPassword("");
    setConfirmPassword("");
    setError("");
    setInfo("");
  }

  if (user) {
    return (
      <div className="auth-signed-in" title={`${user.name} · ${user.email}（Supabase 云端账号）`}>
        <span className="auth-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="auth-name">{user.name}</span>
        <button type="button" className="auth-logout" onClick={() => void handleLogout()}>退出</button>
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
                <div className="section-kicker">ACCOUNT <span>/</span> CLOUD AUTH</div>
                <h2 id="auth-modal-title">{mode === "login" ? "登录账号" : "注册账号"}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="关闭登录窗口" onClick={() => setOpen(false)}>×</button>
            </div>

            <div className="auth-mode-tabs" role="tablist" aria-label="登录或注册">
              <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => chooseMode("login")}>登录</button>
              <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => chooseMode("register")}>注册</button>
            </div>

            <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
              {mode === "register" && (
                <label className="form-field">
                  <span>显示名称</span>
                  <input type="text" required minLength={2} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder="例如 Austin" autoComplete="name" />
                </label>
              )}
              <label className="form-field">
                <span>邮箱</span>
                <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" spellCheck={false} />
              </label>
              <label className="form-field">
                <span>密码</span>
                <input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 6 位" autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </label>
              {mode === "register" && (
                <label className="form-field">
                  <span>确认密码</span>
                  <input type="password" required minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="再次输入密码" autoComplete="new-password" />
                </label>
              )}

              {error && <div className="auth-error" role="alert">{error}</div>}
              {info && <div className="auth-info" role="status">{info}</div>}

              <div className="auth-warning" role="note">
                <strong>账号说明：</strong>账号由 Supabase Auth 管理；登录后同一个邮箱可在不同设备登录，Social Filter、Alert 已读状态、报告 API 设置与智能体来源等个人偏好会同步到该账号。注册后需要先完成邮箱确认。请勿在公共电脑保持登录；API Key 等敏感信息请谨慎填写。
              </div>

              <div className="auth-form-foot">
                <span className="auth-account-count">邮箱登录 · 跨设备同步</span>
                <div className="auth-form-actions">
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setOpen(false)}>取消</button>
                  <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
                    {busy ? "处理中…" : mode === "login" ? "登录" : "注册"}
                  </button>
                </div>
              </div>
            </form>

            <button type="button" className="auth-switch-link" onClick={() => chooseMode(mode === "login" ? "register" : "login")}>
              {mode === "login" ? "还没有账号？去注册" : "已有账号？去登录"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
