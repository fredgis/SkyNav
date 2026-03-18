import { useRef, useState } from "react";
import { getApiBaseUrl } from "@/lib/api-config";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type ChatRole = "user" | "assistant";
interface DisplayMessage {
  id: string;
  role: ChatRole;
  content: string;
}

function normalizeAssistantMarkdown(content: string): string {
  const normalizedNewlines = content.includes("\\n") && !content.includes("\n") ? content.replace(/\\n/g, "\n") : content;
  return normalizedNewlines.replace(/\r\n/g, "\n").trim();
}

function AssistantMessage({ content }: { content: string }) {
  const normalizedContent = normalizeAssistantMarkdown(content);

  return (
    <div style={{ fontSize: 14, lineHeight: 1.65, width: "100%", overflowWrap: "anywhere" }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h1 style={{ margin: "0 0 10px", fontSize: 22, lineHeight: 1.2 }}>{children}</h1>,
          h2: ({ children }) => <h2 style={{ margin: "0 0 10px", fontSize: 18, lineHeight: 1.25 }}>{children}</h2>,
          h3: ({ children }) => <h3 style={{ margin: "0 0 8px", fontSize: 16, lineHeight: 1.3 }}>{children}</h3>,
          p: ({ children }) => <p style={{ margin: "0 0 10px" }}>{children}</p>,
          ul: ({ children }) => <ul style={{ margin: "0 0 10px", paddingLeft: 20 }}>{children}</ul>,
          ol: ({ children }) => <ol style={{ margin: "0 0 10px", paddingLeft: 20 }}>{children}</ol>,
          li: ({ children }) => <li style={{ marginBottom: 4 }}>{children}</li>,
          strong: ({ children }) => <strong style={{ color: "#0F172A", fontWeight: 700 }}>{children}</strong>,
          pre: ({ children }) => (
            <pre
              style={{
                margin: "0 0 10px",
                padding: 12,
                overflowX: "auto",
                maxWidth: "100%",
                borderRadius: 10,
                background: "#0F172A",
                color: "#E2E8F0",
                boxSizing: "border-box",
              }}
            >
              {children}
            </pre>
          ),
          code: (props) => {
            const { children } = props;
            const inline = Boolean((props as { inline?: boolean }).inline);

            return inline ? (
              <code
                style={{
                  background: "#E2E8F0",
                  borderRadius: 6,
                  padding: "1px 5px",
                  fontSize: 13,
                  fontFamily: "Consolas, 'SFMono-Regular', monospace",
                  whiteSpace: "break-spaces",
                }}
              >
                {children}
              </code>
            ) : (
              <code
                style={{
                  fontSize: 13,
                  fontFamily: "Consolas, 'SFMono-Regular', monospace",
                  whiteSpace: "pre",
                }}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div style={{ overflowX: "auto", margin: "0 0 10px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead style={{ background: "#E0F2FE" }}>{children}</thead>,
          th: ({ children }) => (
            <th
              style={{
                textAlign: "left",
                padding: "8px 10px",
                borderBottom: "1px solid #BFDBFE",
                whiteSpace: "nowrap",
              }}
            >
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td style={{ padding: "8px 10px", borderBottom: "1px solid #E5E7EB", verticalAlign: "top" }}>
              {children}
            </td>
          ),
          blockquote: ({ children }) => (
            <blockquote
              style={{
                margin: "0 0 10px",
                padding: "8px 12px",
                borderLeft: "3px solid #38BDF8",
                background: "#F0F9FF",
                color: "#334155",
              }}
            >
              {children}
            </blockquote>
          ),
        }}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}

function stringifyMessageContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("\n");
  }
  if (content == null) return "";
  try {
    return JSON.stringify(content, null, 2);
  } catch {
    return String(content);
  }
}

async function fetchAssistantReply(messages: DisplayMessage[], signal: AbortSignal): Promise<string> {
  const response = await fetch(`${getApiBaseUrl()}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    }),
    signal,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(errorBody || `HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { reply?: unknown };
  return stringifyMessageContent(payload.reply).trim();
}

export function AgentSidebar() {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  function createMessageId() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  async function handleSend() {
    const nextMessage = draft.trim();
    if (!nextMessage) return;

    const optimisticMessage = {
      id: createMessageId(),
      role: "user" as const,
      content: nextMessage,
    };

    setSendError(null);
    const nextMessages = [...messages, optimisticMessage];
    setMessages(nextMessages);
    setDraft("");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    try {
      const reply = await fetchAssistantReply(nextMessages, controller.signal);
      setMessages((previous) => [
        ...previous,
        {
          id: createMessageId(),
          role: "assistant",
          content: reply || "I couldn't generate a useful response.",
        },
      ]);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setSendError("The assistant could not process the message.");
      console.error("[AgentSidebar] Failed to send message:", error);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsLoading(false);
    }
  }

  function handleClear() {
    abortRef.current?.abort();
    setDraft("");
    setSendError(null);
    setMessages([]);
  }

  return (
    <div
      className="copilot-sidebar-root"
      style={{
        height: "100%",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#f8fafc",
        minHeight: 0,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <div style={{ padding: "16px 16px 12px", borderBottom: "1px solid #E5E7EB", background: "#FFFFFF" }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>SkyNav Agent 🎈</div>
        <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.5, color: "#374151" }}>
          Welcome to SkyNav! Ask me about your balloon fleet, weather conditions, or flight planning.
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflowY: "auto",
          overflowX: "hidden",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {messages.length === 0 && (
          <div style={{ fontSize: 13, color: "#6B7280", background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: 12 }}>
            Start a conversation with the fleet agent.
          </div>
        )}

        {sendError && (
          <div
            style={{
              alignSelf: "stretch",
              background: "#FEF2F2",
              color: "#B91C1C",
              border: "1px solid #FECACA",
              borderRadius: 12,
              padding: "10px 12px",
              fontSize: 13,
            }}
          >
            {sendError}
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            style={{
              alignSelf: message.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "100%",
              width: message.role === "assistant" ? "100%" : "fit-content",
              background: message.role === "user" ? "#1D4ED8" : "#FFFFFF",
              color: message.role === "user" ? "#FFFFFF" : "#111827",
              border: message.role === "user" ? "none" : "1px solid #E5E7EB",
              borderRadius: 14,
              padding: "10px 12px",
              whiteSpace: message.role === "user" ? "pre-wrap" : "normal",
              wordBreak: "break-word",
              overflow: "hidden",
              boxSizing: "border-box",
              boxShadow: message.role === "user" ? "0 6px 20px rgba(29,78,216,0.18)" : "0 2px 10px rgba(15,23,42,0.06)",
            }}
          >
            {message.role === "assistant" ? (
              <AssistantMessage content={message.content || "…"} />
            ) : (
              message.content || "…"
            )}
          </div>
        ))}

        {isLoading && (
          <div
            style={{
              alignSelf: "flex-start",
              maxWidth: "100%",
              background: "#FFFFFF",
              color: "#475569",
              border: "1px solid #E5E7EB",
              borderRadius: 14,
              padding: "10px 12px",
              boxSizing: "border-box",
              boxShadow: "0 2px 10px rgba(15,23,42,0.06)",
            }}
          >
            Thinking...
          </div>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSend();
        }}
        style={{
          borderTop: "1px solid #E5E7EB",
          background: "#FFFFFF",
          padding: 12,
          position: "relative",
          zIndex: 20,
          pointerEvents: "auto",
        }}
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Ask about fleet status, weather, or flight planning..."
          style={{
            width: "100%",
            minHeight: 92,
            resize: "vertical",
            borderRadius: 12,
            border: "1px solid #CBD5E1",
            padding: 12,
            font: "inherit",
            boxSizing: "border-box",
            outline: "none",
            pointerEvents: "auto",
            position: "relative",
            zIndex: 21,
          }}
        />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 8 }}>
          <button
            type="button"
            onClick={handleClear}
            onMouseDown={(event) => {
              event.preventDefault();
              handleClear();
            }}
            style={{
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              borderRadius: 10,
              padding: "8px 12px",
              cursor: "pointer",
              pointerEvents: "auto",
              position: "relative",
              zIndex: 21,
            }}
          >
            Clear
          </button>

          <div style={{ display: "flex", gap: 8 }}>
            {isLoading && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                style={{
                  border: "1px solid #FCA5A5",
                  background: "#FEF2F2",
                  color: "#B91C1C",
                  borderRadius: 10,
                  padding: "8px 12px",
                  cursor: "pointer",
                  pointerEvents: "auto",
                  position: "relative",
                  zIndex: 21,
                }}
              >
                Stop
              </button>
            )}
            <button
              type="submit"
              disabled={!draft.trim()}
              onMouseDown={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              style={{
                border: "none",
                background: !draft.trim() ? "#93C5FD" : "#2563EB",
                color: "#FFFFFF",
                borderRadius: 10,
                padding: "8px 14px",
                cursor: !draft.trim() ? "not-allowed" : "pointer",
                fontWeight: 600,
                pointerEvents: "auto",
                position: "relative",
                zIndex: 21,
              }}
            >
              Send
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
