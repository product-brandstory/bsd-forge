"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

type Props = {
  name: string;
  email: string;
  isSuperAdmin?: boolean;
  planLabel?: string | null;
  creditsLabel?: string | null;
};

function initialOf(name: string, email: string) {
  const s = (name || email || "?").trim();
  return (s.charAt(0) || "?").toUpperCase();
}

export function AccountMenu({
  name,
  email,
  isSuperAdmin = false,
  planLabel = null,
  creditsLabel = null,
}: Props) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const letter = initialOf(name, email);

  useEffect(() => {
    setDark(localStorage.getItem("forge-theme") !== "light");
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    const mode = nextDark ? "dark" : "light";
    localStorage.setItem("forge-theme", mode);
    document.documentElement.classList.toggle("dark", nextDark);
    document.documentElement.style.colorScheme = mode;
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div ref={rootRef} className="account-menu-root">
      <button
        type="button"
        className="account-switcher"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="account-avatar" aria-hidden>
          {letter}
        </span>
        <span className="account-switcher-copy">
          <span className="account-switcher-name">{name || "Account"}</span>
          <span className="account-switcher-email">{email}</span>
        </span>
        <span className="account-switcher-caret" aria-hidden>
          ▾
        </span>
      </button>

      {open ? (
        <div id={menuId} className="account-menu" role="menu">
          <div className="account-menu-head">
            <span className="account-avatar account-avatar-lg" aria-hidden>
              {letter}
            </span>
            <div className="account-menu-head-copy">
              <div className="account-menu-head-name">{name || "Account"}</div>
              <div className="account-menu-head-email">{email}</div>
              {planLabel || creditsLabel ? (
                <div className="account-menu-head-meta">
                  {[planLabel, creditsLabel ? `Credits ${creditsLabel}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              ) : null}
            </div>
          </div>

          <div className="account-menu-section">
            <Link
              href="/plans"
              role="menuitem"
              className="account-menu-item"
              onClick={() => setOpen(false)}
            >
              <span className="account-menu-icon" aria-hidden>
                <IconUser />
              </span>
              <span className="account-menu-label">Profile & plan</span>
            </Link>

            <Link
              href="/settings/mcp"
              role="menuitem"
              className="account-menu-item"
              onClick={() => setOpen(false)}
            >
              <span className="account-menu-icon" aria-hidden>
                <IconKey />
              </span>
              <span className="account-menu-label">Connect MCP</span>
            </Link>

            {isSuperAdmin ? (
              <Link
                href="/admin"
                role="menuitem"
                className="account-menu-item"
                onClick={() => setOpen(false)}
              >
                <span className="account-menu-icon" aria-hidden>
                  <IconShield />
                </span>
                <span className="account-menu-label">Admin</span>
              </Link>
            ) : null}

            <button
              type="button"
              role="menuitem"
              className="account-menu-item"
              onClick={toggleTheme}
            >
              <span className="account-menu-icon" aria-hidden>
                <IconMoon />
              </span>
              <span className="account-menu-label">Dark mode</span>
              <span
                className={`account-toggle ${dark ? "is-on" : ""}`}
                aria-hidden
              />
            </button>
          </div>

          <div className="account-menu-section account-menu-section-foot">
            <button
              type="button"
              role="menuitem"
              className="account-menu-item is-danger"
              onClick={() => void signOut()}
            >
              <span className="account-menu-icon" aria-hidden>
                <IconSignOut />
              </span>
              <span className="account-menu-label">Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function IconUser() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3 13c.8-2.2 2.6-3.4 5-3.4s4.2 1.2 5 3.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconKey() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="5.5" cy="8" r="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 8h5.5M11.5 8v2.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M8 2.5l5 2v3.2c0 3.1-2.1 5.3-5 6.3-2.9-1-5-3.2-5-6.3V4.5l5-2z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconMoon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M13 9.2A5.2 5.2 0 0 1 6.8 3 5.5 5.5 0 1 0 13 9.2z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconSignOut() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M6.5 3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2.5M7 8h6M10.5 5.5 13 8l-2.5 2.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
