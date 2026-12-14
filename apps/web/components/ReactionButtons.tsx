"use client";

import { useEffect, useRef, useState } from "react";

type ReactionType = "want_to_eat" | "have_eaten";
type Counts = { want_to_eat: number; have_eaten: number };

const CLIENT_TOKEN_KEY = "mc_client_token";
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function getClientToken(): string {
  if (typeof window === "undefined") return "";
  try {
    let token = localStorage.getItem(CLIENT_TOKEN_KEY);
    if (!token) {
      token = crypto.randomUUID();
      localStorage.setItem(CLIENT_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return "";
  }
}

function activeKey(campaignId: string, type: ReactionType) {
  return `mc_reacted_${campaignId}_${type}`;
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      execute: (container: HTMLElement, options?: Record<string, unknown>) => void;
      reset: (widgetId: string) => void;
    };
  }
}

export default function ReactionButtons({ campaignId }: { campaignId: string }) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [active, setActive] = useState<{ want_to_eat: boolean; have_eaten: boolean }>({
    want_to_eat: false,
    have_eaten: false,
  });
  const [pending, setPending] = useState<ReactionType | null>(null);
  const widgetContainerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const resolveTokenRef = useRef<((token: string, error?: string) => void) | null>(null);

  useEffect(() => {
    fetch(`/api/reactions/${campaignId}`)
      .then((r) => r.json())
      .then(setCounts)
      .catch(() => setCounts({ want_to_eat: 0, have_eaten: 0 }));

    try {
      setActive({
        want_to_eat: localStorage.getItem(activeKey(campaignId, "want_to_eat")) === "1",
        have_eaten: localStorage.getItem(activeKey(campaignId, "have_eaten")) === "1",
      });
    } catch {
      // localStorageが使えない(プライベートモード等)場合は未投票扱いで進める
    }
  }, [campaignId]);

  /** Turnstile のスクリプトを(まだなら)読み込む。押されたときに初めて読み込むので、ページ表示は重くならない */
  function loadTurnstile(): Promise<void> {
    if (window.turnstile) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SRC}"]`);
      const script = existing ?? document.createElement("script");
      const done = () => (window.turnstile ? resolve() : reject(new Error("turnstile unavailable")));
      script.addEventListener("load", done, { once: true });
      script.addEventListener("error", () => reject(new Error("turnstile load error")), { once: true });
      if (!existing) {
        script.src = TURNSTILE_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
    });
  }

  /**
   * ボット判定のトークンを取る。以前は next/script の onLoad でウィジェットを作っていたが、
   * onLoad が呼ばれずウィジェットが作られないまま空のトークンを送り、投票が保存されていなかった。
   * ここでは押されたときに確実に作ってから実行する。失敗した場合はエラーコードを返す。
   */
  async function getTurnstileToken(): Promise<{ token: string; error?: string }> {
    if (!SITE_KEY) return { token: "" };
    try {
      await loadTurnstile();
    } catch (e) {
      return { token: "", error: e instanceof Error ? e.message : "load error" };
    }
    const ts = window.turnstile!;
    const container = widgetContainerRef.current;
    if (!container) return { token: "", error: "no container" };

    return new Promise((resolve) => {
      const timer = setTimeout(() => finish({ token: "", error: "timeout" }), 20000);
      function finish(result: { token: string; error?: string }) {
        clearTimeout(timer);
        resolveTokenRef.current = null;
        resolve(result);
      }
      resolveTokenRef.current = (token: string, error?: string) => finish({ token, error });

      if (widgetIdRef.current === null) {
        widgetIdRef.current = ts.render(container, {
          sitekey: SITE_KEY,
          execution: "execute",
          appearance: "interaction-only",
          callback: (token: string) => resolveTokenRef.current?.(token),
          "error-callback": (code: string) => {
            resolveTokenRef.current?.("", `turnstile ${code}`);
            return true;
          },
        });
      } else {
        // トークンは使い捨てなので、2回目以降はリセットしてから取り直す
        ts.reset(widgetIdRef.current);
      }
      ts.execute(container, {});
    });
  }

  async function handleClick(type: ReactionType) {
    if (pending || !counts) return;
    setPending(type);

    const wasActive = active[type];
    const delta = wasActive ? -1 : 1;
    setActive((prev) => ({ ...prev, [type]: !wasActive }));
    setCounts((prev) => (prev ? { ...prev, [type]: prev[type] + delta } : prev));

    try {
      const { token: turnstileToken, error: turnstileError } = await getTurnstileToken();
      const clientToken = getClientToken();
      const res = await fetch("/api/reactions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, reactionType: type, clientToken, turnstileToken, turnstileError }),
      });
      if (!res.ok) throw new Error("toggle failed");
      const data: { active: boolean; counts: Counts } = await res.json();
      setCounts(data.counts);
      setActive((prev) => ({ ...prev, [type]: data.active }));
      try {
        if (data.active) localStorage.setItem(activeKey(campaignId, type), "1");
        else localStorage.removeItem(activeKey(campaignId, type));
      } catch {
        // noop
      }
    } catch {
      setActive((prev) => ({ ...prev, [type]: wasActive }));
      setCounts((prev) => (prev ? { ...prev, [type]: prev[type] - delta } : prev));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {/* ボット判定のウィジェット置き場。普段は見えず、確認が必要なときだけチェック欄が出る */}
      <div ref={widgetContainerRef} className="basis-full empty:hidden" />

      <button
        type="button"
        onClick={() => handleClick("want_to_eat")}
        disabled={pending !== null || !counts}
        aria-pressed={active.want_to_eat}
        className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
          active.want_to_eat
            ? "border-orange-500 bg-orange-500 text-white"
            : "border-gray-200 bg-white text-gray-700 hover:border-orange-300"
        }`}
      >
        🙋 食べたい {counts ? counts.want_to_eat : "–"}
      </button>

      <button
        type="button"
        onClick={() => handleClick("have_eaten")}
        disabled={pending !== null || !counts}
        aria-pressed={active.have_eaten}
        className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
          active.have_eaten
            ? "border-green-600 bg-green-600 text-white"
            : "border-gray-200 bg-white text-gray-700 hover:border-green-300"
        }`}
      >
        ✅ 食べたよ {counts ? counts.have_eaten : "–"}
      </button>
    </div>
  );
}
