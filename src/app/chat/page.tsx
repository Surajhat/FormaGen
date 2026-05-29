"use client";

import "@crayonai/react-ui/styles/index.css";
import { ThemeProvider, C1Component } from "@thesysai/genui-sdk";
import { useRouter } from "next/navigation";
import { useChat } from "../context/ChatContext";
import { useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { flushSync } from "react-dom";

/** Document augmented with the (still-experimental) View Transitions API. */
type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> };
};

type ExportFormat = "pdf" | "png" | "svg";

const EXPORT_OPTIONS: { format: ExportFormat; label: string; icon: ReactNode }[] = [
  {
    format: "pdf",
    label: "PDF document",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
  },
  {
    format: "png",
    label: "PNG image",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
      </svg>
    ),
  },
  {
    format: "svg",
    label: "SVG vector",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
      </svg>
    ),
  },
];

export default function ChatPage() {
  const router = useRouter();
  const {
    query,
    setQuery,
    currentResponse,
    setCurrentResponse,
    isLoading,
    messages,
    selectedMessageId,
    selectMessage,
    deleteMessage,
    sendMessage,
    theme,
    toggleTheme,
    clearAll,
  } = useChat();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const responseScrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "png" | "svg" | null>(null);

  const isDark = theme === "dark";

  // Return to landing page once there is nothing left to show.
  useEffect(() => {
    if (messages.length === 0 && !isLoading && !currentResponse) {
      router.push("/");
    }
  }, [messages, isLoading, currentResponse, router]);

  // Keep a conversation selected by default.
  useEffect(() => {
    if (messages.length > 0 && !selectedMessageId) {
      selectMessage(messages[0].id);
    }
  }, [messages, selectedMessageId, selectMessage]);

  // Reset the reading position whenever a different conversation is opened.
  useEffect(() => {
    const el = responseScrollRef.current;
    if (el) el.scrollTop = 0;
    nearBottomRef.current = true;
    setShowScrollDown(false);
  }, [selectedMessageId]);

  // While streaming, stick to the bottom only if the user is already there.
  useEffect(() => {
    const el = responseScrollRef.current;
    if (!el) return;
    if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [currentResponse, isLoading]);

  // Dismiss the export menu on outside-click / Escape.
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);

  const handleResponseScroll = useCallback(() => {
    const el = responseScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom < 120;
    setShowScrollDown(distanceFromBottom > 260);
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = responseScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    nearBottomRef.current = true;
    setShowScrollDown(false);
  }, []);

  const handleSend = async () => {
    if (!query.trim() || isLoading) return;
    await sendMessage(query);
  };

  const handleSelect = (id: string) => {
    selectMessage(id);
    setSidebarOpen(false);
  };

  const handleNewChat = () => {
    clearAll();
    router.push("/");
  };

  /**
   * Toggle the colour scheme with a diagonal reveal that blooms from the
   * theme button (top-right) outward to the bottom-left — using the View
   * Transitions API, with a graceful instant swap where it isn't supported.
   */
  const handleToggleTheme = useCallback(() => {
    const doc = document as ViewTransitionDocument;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!doc.startViewTransition || prefersReducedMotion) {
      toggleTheme();
      return;
    }

    const rect = themeBtnRef.current?.getBoundingClientRect();
    const originX = rect ? rect.left + rect.width / 2 : window.innerWidth - 32;
    const originY = rect ? rect.top + rect.height / 2 : 32;
    const endRadius = Math.hypot(
      Math.max(originX, window.innerWidth - originX),
      Math.max(originY, window.innerHeight - originY)
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => toggleTheme());
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${originX}px ${originY}px)`,
              `circle(${endRadius}px at ${originX}px ${originY}px)`,
            ],
          },
          {
            duration: 680,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        /* transition was skipped — theme already applied */
      });
  }, [toggleTheme]);

  const selectedMessage = messages.find((m) => m.id === selectedMessageId);
  // While a request is in flight, surface the live stream (and the prompt
  // being answered) rather than the previously selected conversation.
  const activeResponse = isLoading
    ? currentResponse
    : selectedMessage?.response || currentResponse;
  const activePrompt = isLoading
    ? query || selectedMessage?.query || "Generating…"
    : selectedMessage?.query || query || "Select a conversation to begin";

  // Export the rendered response as a downloadable file.
  const exportFileBase = useCallback(() => {
    const raw =
      selectedMessage?.title || selectedMessage?.query || query || "formagen-response";
    const slug = raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-+|-+$)/g, "")
      .slice(0, 48);
    return slug || "formagen-response";
  }, [selectedMessage, query]);

  const handleExport = useCallback(
    async (format: "pdf" | "png" | "svg") => {
      const node = exportRef.current;
      if (!node || exporting) return;
      setExportMenuOpen(false);
      setExporting(format);

      const backgroundColor = isDark ? "#0a0a0c" : "#fcfcfd";
      const base = exportFileBase();

      const triggerDownload = (href: string, filename: string) => {
        const a = document.createElement("a");
        a.href = href;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      };

      try {
        if (format === "svg") {
          const { toSvg } = await import("html-to-image");
          const dataUrl = await toSvg(node, { backgroundColor, cacheBust: true });
          triggerDownload(dataUrl, `${base}.svg`);
        } else if (format === "png") {
          const { toPng } = await import("html-to-image");
          const dataUrl = await toPng(node, {
            backgroundColor,
            cacheBust: true,
            pixelRatio: 2,
          });
          triggerDownload(dataUrl, `${base}.png`);
        } else {
          const [{ toCanvas }, { jsPDF }] = await Promise.all([
            import("html-to-image"),
            import("jspdf"),
          ]);
          const canvas = await toCanvas(node, {
            backgroundColor,
            cacheBust: true,
            pixelRatio: 2,
          });
          const w = node.offsetWidth;
          const h = node.offsetHeight;
          const pdf = new jsPDF({
            orientation: w >= h ? "landscape" : "portrait",
            unit: "px",
            format: [w, h],
            compress: true,
          });
          pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, w, h);
          pdf.save(`${base}.pdf`);
        }
      } catch (err) {
        console.error("Export failed:", err);
      } finally {
        setExporting(null);
      }
    },
    [exporting, isDark, exportFileBase]
  );

  // Shared monochrome tokens
  const surfaceBorder = isDark ? "border-white/[0.08]" : "border-black/[0.07]";
  const glassSurface = isDark ? "bg-white/[0.045]" : "bg-white/60";
  const glassSurfaceStrong = isDark ? "bg-white/[0.06]" : "bg-white/70";
  const iconBtn = `flex items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
    isDark
      ? "bg-white/[0.05] hover:bg-white/[0.1] text-white/70 hover:text-white border-white/[0.08] hover:border-white/[0.16]"
      : "bg-black/[0.03] hover:bg-black/[0.06] text-black/70 hover:text-black border-black/[0.06] hover:border-black/[0.12]"
  }`;

  return (
    <div
      className={`relative h-screen flex flex-col overflow-hidden ${
        isDark ? "bg-[#08080a] text-white" : "bg-[#f1f1f3] text-[#0d0d0d]"
      }`}
    >
      {/* Ambient monochrome depth */}
      <div className="ambient" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        <div className="bg-grid" />
      </div>

      {/* ============================ Header ============================ */}
      <header
        className={`relative z-30 flex-shrink-0 glass-blur-strong border-b ${surfaceBorder} ${glassSurfaceStrong}`}
      >
        <div className="px-4 sm:px-6 lg:px-10 xl:px-14 h-[68px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
            {/* Mobile: open conversations */}
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open conversations"
              className={`lg:hidden -ml-1 w-10 h-10 ${iconBtn}`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>

            {/* Brand */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-lg ${
                  isDark
                    ? "bg-gradient-to-br from-white to-gray-300 text-black shadow-white/10"
                    : "bg-gradient-to-br from-[#1a1a1a] to-black text-white shadow-black/20"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                </svg>
              </div>
              <div className="min-w-0">
                <span className={`font-bold text-base leading-tight tracking-tight ${isDark ? "text-white" : "text-[#0d0d0d]"}`}>
                  FormaGen
                </span>
                <p className={`hidden sm:block text-[11px] leading-tight ${isDark ? "text-white/40" : "text-black/40"}`}>
                  Chat Interface
                </p>
              </div>
            </div>

            <div className={`hidden sm:block h-7 w-px ${isDark ? "bg-white/[0.1]" : "bg-black/[0.08]"}`} />

            {/* New chat */}
            <button
              onClick={handleNewChat}
              aria-label="Start a new chat"
              className={`gap-2 px-3.5 sm:px-5 h-10 text-sm font-medium ${iconBtn}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className={`hidden md:inline-flex items-center gap-2 text-xs font-medium px-3.5 h-9 rounded-lg border ${
                isDark ? "bg-white/[0.04] text-white/45 border-white/[0.06]" : "bg-black/[0.025] text-black/45 border-black/[0.05]"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isDark ? "bg-white/40" : "bg-black/40"}`} />
              {messages.length} conversation{messages.length !== 1 ? "s" : ""}
            </span>

            {/* Theme switch — origin point for the diagonal reveal */}
            <button
              ref={themeBtnRef}
              onClick={handleToggleTheme}
              aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
              title={`Switch to ${isDark ? "light" : "dark"} mode`}
              className={`w-10 h-10 ${iconBtn}`}
            >
              {isDark ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ============================ Body ============================ */}
      <div className="relative flex-1 flex overflow-hidden">
        {/* Mobile backdrop */}
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className={`lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${
            sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        />

        {/* --------------------- Sidebar --------------------- */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-50 lg:z-auto w-[86%] max-w-[330px] lg:w-[340px] lg:max-w-none flex-shrink-0 flex flex-col glass-blur-strong border-r ${surfaceBorder} ${glassSurface} transform transition-transform duration-300 ease-out ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          {/* Section header */}
          <div className={`flex-shrink-0 px-5 h-[60px] flex items-center justify-between border-b ${isDark ? "border-white/[0.05]" : "border-black/[0.05]"}`}>
            <div className="flex items-center gap-2.5">
              <svg className={`w-4 h-4 ${isDark ? "text-white/50" : "text-black/50"}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h2 className={`text-sm font-semibold tracking-tight ${isDark ? "text-white/75" : "text-black/75"}`}>
                Recent Conversations
              </h2>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close conversations"
              className={`lg:hidden w-8 h-8 ${iconBtn}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Conversation list */}
          <div className="flex-1 overflow-y-auto scroll-area scroll-fade-y px-3 py-3">
            {messages.length === 0 ? (
              <div className={`text-center py-16 px-6 ${isDark ? "text-white/30" : "text-black/30"}`}>
                <div className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center ${isDark ? "bg-white/[0.04]" : "bg-black/[0.03]"}`}>
                  <svg className="w-7 h-7 opacity-60" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
                  </svg>
                </div>
                <p className="text-sm font-medium">No conversations yet</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {messages.map((msg, i) => {
                  const active = selectedMessageId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      onClick={() => handleSelect(msg.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelect(msg.id);
                        }
                      }}
                      style={{ animationDelay: `${Math.min(i, 12) * 28}ms` }}
                      className={`group animate-row-in relative flex items-start gap-3 p-3 rounded-2xl cursor-pointer border transition-all duration-200 outline-none ${
                        active
                          ? isDark
                            ? "bg-white/[0.08] border-white/[0.14] shadow-lg shadow-black/20 glass-edge"
                            : "bg-white/80 border-black/[0.1] shadow-md shadow-black/[0.06] glass-edge"
                          : isDark
                            ? "border-transparent hover:bg-white/[0.04] hover:border-white/[0.08]"
                            : "border-transparent hover:bg-black/[0.03] hover:border-black/[0.06]"
                      }`}
                    >
                      {active && (
                        <span className={`absolute left-0 top-1/2 -translate-y-1/2 h-7 w-[3px] rounded-full ${isDark ? "bg-white" : "bg-black"}`} />
                      )}
                      <div
                        className={`w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center transition-colors ${
                          active
                            ? isDark
                              ? "bg-white text-black"
                              : "bg-[#0d0d0d] text-white"
                            : isDark
                              ? "bg-white/[0.07] text-white/60"
                              : "bg-black/[0.05] text-black/55"
                        }`}
                      >
                        <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0 pt-0.5">
                        <p className={`text-sm font-medium leading-snug line-clamp-2 ${isDark ? "text-white" : "text-[#0d0d0d]"}`}>
                          {msg.title}
                        </p>
                        <p className={`text-[11px] mt-1 ${isDark ? "text-white/35" : "text-black/35"}`}>
                          {new Date(msg.timestamp).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMessage(msg.id);
                        }}
                        aria-label="Delete conversation"
                        className={`flex-shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-200 ${
                          isDark
                            ? "hover:bg-white/[0.12] text-white/35 hover:text-white"
                            : "hover:bg-black/[0.08] text-black/35 hover:text-black"
                        }`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className={`flex-shrink-0 p-3.5 border-t ${isDark ? "border-white/[0.06]" : "border-black/[0.05]"}`}>
            <div
              className={`rounded-2xl overflow-hidden glass-edge transition-colors ${
                isDark
                  ? "bg-white/[0.04] border border-white/[0.09] focus-within:border-white/[0.2]"
                  : "bg-white/80 border border-black/[0.08] focus-within:border-black/[0.18]"
              }`}
            >
              <textarea
                ref={textareaRef}
                rows={3}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !isLoading) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Send a follow-up message…"
                aria-label="Message input"
                className={`w-full resize-none px-4 py-3 text-sm bg-transparent focus:outline-none leading-relaxed max-h-40 ${
                  isDark ? "text-white placeholder-white/30" : "text-[#0d0d0d] placeholder-black/30"
                }`}
              />
              <div className={`px-3 py-2.5 flex items-center justify-between border-t ${isDark ? "border-white/[0.06]" : "border-black/[0.05]"}`}>
                <span className={`text-[11px] flex items-center gap-1.5 ${isDark ? "text-white/30" : "text-black/35"}`}>
                  <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${isDark ? "bg-white/[0.08] text-white/50" : "bg-black/[0.05] text-black/50"}`}>↵</kbd>
                  <span>send</span>
                  <span className="opacity-50">·</span>
                  <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${isDark ? "bg-white/[0.08] text-white/50" : "bg-black/[0.05] text-black/50"}`}>⇧↵</kbd>
                  <span>new line</span>
                </span>
                <button
                  onClick={handleSend}
                  disabled={!query.trim() || isLoading}
                  aria-label="Send message"
                  className={`w-9 h-9 flex items-center justify-center rounded-xl transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed active:scale-95 ${
                    isDark ? "bg-white text-black hover:bg-white/90" : "bg-[#0d0d0d] text-white hover:bg-black/85"
                  }`}
                >
                  {isLoading ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* --------------------- Main panel --------------------- */}
        <main className="relative flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Prompt header */}
          <div className={`relative z-30 flex-shrink-0 px-5 sm:px-8 lg:px-12 py-5 border-b ${surfaceBorder} ${glassSurface} glass-blur`}>
            <div className="flex items-center gap-4">
              <div
                className={`w-11 h-11 rounded-2xl flex-shrink-0 flex items-center justify-center border ${
                  isDark ? "bg-white/[0.06] text-white/80 border-white/[0.1]" : "bg-black/[0.04] text-black/70 border-black/[0.08]"
                }`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-[11px] font-semibold uppercase tracking-[0.12em] mb-1 ${isDark ? "text-white/40" : "text-black/40"}`}>
                  Your Prompt
                </p>
                <p className={`text-[15px] font-medium truncate ${isDark ? "text-white" : "text-[#0d0d0d]"}`}>
                  {activePrompt}
                </p>
              </div>
              {isLoading ? (
                <div
                  className={`flex-shrink-0 flex items-center gap-2.5 px-4 h-9 rounded-full text-sm font-medium border ${
                    isDark ? "bg-white/[0.06] text-white/80 border-white/[0.12]" : "bg-black/[0.04] text-black/70 border-black/[0.1]"
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isDark ? "bg-white" : "bg-black"}`} />
                    <span className={`relative inline-flex rounded-full h-2 w-2 ${isDark ? "bg-white" : "bg-black"}`} />
                  </span>
                  Generating
                </div>
              ) : activeResponse ? (
                <div ref={exportMenuRef} className="relative flex-shrink-0">
                  <button
                    onClick={() => setExportMenuOpen((o) => !o)}
                    disabled={!!exporting}
                    aria-haspopup="menu"
                    aria-expanded={exportMenuOpen}
                    aria-label="Export response"
                    className={`gap-2 pl-3.5 pr-3 h-9 text-sm font-medium disabled:opacity-60 ${iconBtn}`}
                  >
                    {exporting ? (
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                      </svg>
                    )}
                    <span className="hidden sm:inline">{exporting ? "Exporting…" : "Export"}</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${exportMenuOpen ? "rotate-180" : ""}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                    </svg>
                  </button>
                  {exportMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Export format"
                      className={`absolute right-0 top-[calc(100%+10px)] z-40 w-52 p-1.5 rounded-2xl glass-blur-strong glass-shadow-lg border origin-top-right animate-scale-in ${
                        isDark ? "bg-[#141416]/90 border-white/[0.1]" : "bg-white/90 border-black/[0.08]"
                      }`}
                    >
                      <p className={`px-2.5 pt-1.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] ${isDark ? "text-white/35" : "text-black/35"}`}>
                        Download as
                      </p>
                      {EXPORT_OPTIONS.map((opt) => (
                        <button
                          key={opt.format}
                          role="menuitem"
                          onClick={() => handleExport(opt.format)}
                          className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                            isDark ? "text-white/80 hover:bg-white/[0.08] hover:text-white" : "text-black/75 hover:bg-black/[0.05] hover:text-black"
                          }`}
                        >
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${isDark ? "bg-white/[0.07] text-white/70" : "bg-black/[0.05] text-black/60"}`}>
                            {opt.icon}
                          </span>
                          <span className="flex-1 text-left">{opt.label}</span>
                          <span className={`text-[10px] font-semibold uppercase tracking-wide ${isDark ? "text-white/30" : "text-black/30"}`}>
                            {opt.format}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Response surface — full-width page */}
          <div
            ref={responseScrollRef}
            onScroll={handleResponseScroll}
            className={`relative flex-1 overflow-y-auto scroll-area ${isDark ? "bg-[#0a0a0c]" : "bg-[#fcfcfd]"}`}
          >
            <div
              ref={exportRef}
              style={{ colorScheme: isDark ? "dark" : "light" }}
              className={`px-4 sm:px-7 lg:px-10 py-6 sm:py-8 ${isDark ? "bg-[#0a0a0c] text-white" : "bg-[#fcfcfd] text-[#0d0d0d]"}`}
            >
              {activeResponse ? (
                <div className="animate-scale-in">
                  <ThemeProvider mode={isDark ? "dark" : "light"}>
                    <C1Component
                      c1Response={activeResponse}
                      isStreaming={isLoading}
                      updateMessage={(message) => setCurrentResponse(message)}
                      onAction={({ llmFriendlyMessage }) => {
                        if (!isLoading) {
                          setQuery(llmFriendlyMessage);
                          sendMessage(llmFriendlyMessage);
                        }
                      }}
                    />
                  </ThemeProvider>
                </div>
              ) : isLoading ? (
                <div className="max-w-3xl mx-auto py-4 space-y-5">
                  <div className={`shimmer h-7 w-2/5 rounded-xl ${isDark ? "bg-white/[0.06]" : "bg-black/[0.05]"}`} />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className={`shimmer h-24 rounded-2xl ${isDark ? "bg-white/[0.05]" : "bg-black/[0.04]"}`} />
                    ))}
                  </div>
                  <div className={`shimmer h-52 rounded-2xl ${isDark ? "bg-white/[0.05]" : "bg-black/[0.04]"}`} />
                  <div className="space-y-2.5">
                    {[100, 94, 97, 85].map((w, i) => (
                      <div
                        key={i}
                        className={`shimmer h-4 rounded-lg ${isDark ? "bg-white/[0.06]" : "bg-black/[0.05]"}`}
                        style={{ width: `${w}%` }}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className={`min-h-[58vh] flex flex-col items-center justify-center text-center px-6 ${isDark ? "text-white/30" : "text-black/35"}`}>
                  <div className={`w-16 h-16 mb-5 rounded-3xl flex items-center justify-center ${isDark ? "bg-white/[0.04]" : "bg-black/[0.03]"}`}>
                    <svg className="w-8 h-8 opacity-60" fill="none" stroke="currentColor" strokeWidth={1.25} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                    </svg>
                  </div>
                  <p className="text-lg font-semibold mb-1.5">No response yet</p>
                  <p className="text-sm">Send a message to generate a UI component</p>
                </div>
              )}
            </div>
          </div>

          {/* Scroll-to-bottom (panel-scoped) */}
          <button
            onClick={scrollToBottom}
            aria-label="Scroll to latest"
            className={`absolute bottom-6 right-6 z-20 w-11 h-11 rounded-full glass-blur-strong border flex items-center justify-center shadow-xl transition-all duration-300 ${
              showScrollDown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none"
            } ${
              isDark ? "bg-white/[0.12] border-white/[0.18] text-white hover:bg-white/[0.2]" : "bg-white/85 border-black/[0.1] text-black hover:bg-white"
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
            </svg>
          </button>
        </main>
      </div>
    </div>
  );
}
