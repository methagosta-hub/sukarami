"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUp, Bot, CheckCircle2, Headset, LoaderCircle, MessageCircle,
  RotateCcw, ShieldCheck, Sparkles, UserRound, X, Minimize2
} from "lucide-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  escalated?: boolean;
};

const SUGGESTIONS = [
  "Bagaimana memproses permohonan warga?",
  "Bagaimana membuat Master Template surat?",
  "Bagaimana menggunakan Peta Kependudukan?"
];

const INTRO_MESSAGE: ChatMessage = {
  id: "intro",
  role: "assistant",
  content: "Halo! Saya Asisten Desa Sukarami. Saya siap membantu menjelaskan cara menggunakan dashboard, memahami alur pekerjaan, dan menemukan langkah yang tepat. Silakan ceritakan pekerjaan yang sedang Anda lakukan."
};

export function AiHelpdeskChat({ userName, uiMode }: { userName: string; uiMode: "classic" | "workflow-os" }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INTRO_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const conversationRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const node = conversationRef.current;
    if (isOpen && node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !loading) setIsOpen(false);
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, loading]);

  async function sendQuestion(question: string) {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: cleanQuestion
    };
    setMessages((current) => [...current, userMessage]);
    setInput("");
    setError("");
    setLoading(true);

    try {
      const history = messages
        .filter((item) => item.id !== "intro")
        .slice(-6)
        .map(({ role, content }) => ({ role, content }));

      const response = await fetch("/api/perangkat/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: cleanQuestion,
          history,
          pageContext: {
            route: pathname,
            uiMode,
            activeTab: document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim() || ""
          }
        })
      });
      const result = await response.json() as {
        answer?: string;
        error?: string;
        escalated?: boolean;
        sources?: string[];
      };

      if (!response.ok) throw new Error(result.error || "Pertanyaan belum dapat diproses.");
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.answer || "Maaf, belum ada jawaban yang dapat ditampilkan.",
          sources: result.sources || [],
          escalated: Boolean(result.escalated)
        }
      ]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Koneksi ke Asisten Desa gagal.");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(input);
    }
  }

  function resetConversation() {
    if (loading) return;
    setMessages([INTRO_MESSAGE]);
    setInput("");
    setError("");
    inputRef.current?.focus();
  }

  return (
    <div className="bj-assistant-root">
      {isOpen && (
        <section className="bj-assistant-panel" role="dialog" aria-label="Asisten Desa Sukarami" aria-modal="false">
          <header className="bj-assistant-header">
            <div className="bj-assistant-brand">
              <span className="bj-assistant-brand__avatar"><Bot size={21} /></span>
              <span className="bj-assistant-brand__copy">
                <strong>Asisten Desa</strong>
                <small><i /> Bantuan operasional Sukarami</small>
              </span>
            </div>
            <div className="bj-assistant-header__actions">
              <button type="button" onClick={resetConversation} disabled={loading} title="Percakapan baru" aria-label="Percakapan baru">
                <RotateCcw size={16} />
              </button>
              <button type="button" onClick={() => setIsOpen(false)} title="Minimalkan Asisten Desa" aria-label="Minimalkan Asisten Desa">
                <Minimize2 size={17} />
              </button>
            </div>
          </header>

          <div className="bj-assistant-intro">
            <span><Sparkles size={14} /> SIAP MEMBANTU</span>
            <p>Asisten digital untuk membantu pekerjaan perangkat desa.</p>
          </div>

          <div className="bj-assistant-messages" ref={conversationRef} aria-live="polite">
            {messages.map((message) => (
              <article className={"bj-assistant-message " + (message.role === "user" ? "is-user" : "is-assistant")} key={message.id}>
                <span className="bj-assistant-message__avatar">
                  {message.role === "user" ? <UserRound size={15} /> : <Bot size={16} />}
                </span>
                <div className="bj-assistant-message__body">
                  <div className="bj-assistant-message__name">{message.role === "user" ? userName : "Asisten Desa"}</div>
                  <div className="bj-assistant-message__bubble">{message.content}</div>
                  {message.escalated && (
                    <div className="bj-assistant-escalation"><Headset size={14} /> Perlu bantuan tim teknis</div>
                  )}
                  {message.sources && message.sources.length > 0 && (
                    <div className="bj-assistant-sources">
                      <span><CheckCircle2 size={12} /> Rujukan panduan</span>
                      {message.sources.map((source) => <small key={source}>{source}</small>)}
                    </div>
                  )}
                </div>
              </article>
            ))}
            {loading && (
              <div className="bj-assistant-thinking"><LoaderCircle size={16} /> Sedang menyiapkan jawaban...</div>
            )}
          </div>

          <div className="bj-assistant-composer">
            {messages.length === 1 && (
              <div className="bj-assistant-suggestions">
                <span>Pertanyaan cepat</span>
                {SUGGESTIONS.map((suggestion) => (
                  <button type="button" key={suggestion} onClick={() => void sendQuestion(suggestion)} disabled={loading}>
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {error && <div className="bj-assistant-error" role="alert">{error}</div>}
            <form className="bj-assistant-form" onSubmit={handleSubmit}>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tanyakan sesuatu tentang pekerjaan desa..."
                maxLength={1200}
                rows={2}
                disabled={loading}
                aria-label="Pertanyaan untuk Asisten Desa"
              />
              <div className="bj-assistant-form__footer">
                <small>Enter untuk kirim · Shift + Enter untuk baris baru</small>
                <button type="submit" disabled={loading || !input.trim()} aria-label="Kirim pertanyaan">
                  {loading ? <LoaderCircle size={16} /> : <ArrowUp size={17} />}
                </button>
              </div>
            </form>
            <p className="bj-assistant-privacy"><ShieldCheck size={12} /> Jangan kirim NIK, nomor KK, password, atau data pribadi warga.</p>
          </div>
        </section>
      )}

      <button
        type="button"
        className={"bj-assistant-launcher" + (isOpen ? " is-open" : "")}
        onClick={() => setIsOpen((value) => !value)}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Tutup Asisten Desa" : "Buka Asisten Desa"}
      >
        {isOpen ? <X size={21} /> : <MessageCircle size={21} />}
        <span>{isOpen ? "Tutup" : "Asisten Desa"}</span>
        {!isOpen && <i aria-hidden="true" />}
      </button>
    </div>
  );
}
