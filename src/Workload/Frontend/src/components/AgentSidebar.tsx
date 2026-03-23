import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getApiBaseUrl } from "@/lib/api-config";
import { useFleetActions } from "@/hooks/useFleetState";
import { useWorkloadClient } from "@/context/WorkloadContext";
import { authHeaders, getFabricToken } from "@/lib/auth-helper";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type ChatRole = "user" | "assistant";
interface DisplayMessage {
  id: string;
  role: ChatRole;
  content: string;
}

interface MapFocusHint {
  selectedBalloonId: string | null;
  mapCenter: { lat: number; lng: number } | null;
  mapZoom: number | null;
}

interface ParsedAssistantContent {
  markdown: string;
  mapFocus: MapFocusHint | null;
  tables: AssistantTable[];
}

interface AssistantTable {
  headers: string[];
  rows: string[][];
}

function normalizeAssistantMarkdown(content: string): string {
  const maybeJsonEncoded = (() => {
    const trimmed = content.trim();
    if (!(trimmed.startsWith("\"") && trimmed.endsWith("\""))) {
      return content;
    }

    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === "string" ? parsed : content;
    } catch {
      return content;
    }
  })();

  const normalizedNewlines = maybeJsonEncoded.includes("\\n") && !maybeJsonEncoded.includes("\n")
    ? maybeJsonEncoded.replace(/\\n/g, "\n")
    : maybeJsonEncoded;

  return normalizedNewlines
    .replace(/\r\n/g, "\n")
    .replace(/\\([*_`#[\](){}.!+-])/g, "$1")
    .trim();
}

function parseMapFocusObject(rawObject: string): MapFocusHint | null {
  try {
    const parsed = JSON.parse(rawObject) as {
      selectedBalloonId?: unknown;
      mapCenter?: { lat?: unknown; lng?: unknown; lon?: unknown } | null;
      mapZoom?: unknown;
    };

    const lat = Number(parsed.mapCenter?.lat);
    const lng = Number(parsed.mapCenter?.lng ?? parsed.mapCenter?.lon);
    const zoom = Number(parsed.mapZoom);

    return {
      selectedBalloonId: typeof parsed.selectedBalloonId === "string" ? parsed.selectedBalloonId : null,
      mapCenter: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
      mapZoom: Number.isFinite(zoom) ? zoom : null,
    };
  } catch {
    return null;
  }
}

function parseMapFocusList(content: string): { mapFocus: MapFocusHint | null; cleanedMarkdown: string } {
  const balloonMatch = content.match(/selectedBalloonId\s*:\s*\*\*?([^*\n]+)\*\*?/i);
  const centerMatch = content.match(/mapCenter\s*:\s*\*\*?\{\s*([\d.-]+)\s*,\s*([\d.-]+)\s*\}\*\*?/i);
  const zoomMatch = content.match(/mapZoom\s*:\s*\*\*?([\d.-]+)\*\*?/i);

  if (!balloonMatch && !centerMatch && !zoomMatch) {
    return { mapFocus: null, cleanedMarkdown: content };
  }

  const lat = centerMatch ? Number(centerMatch[1]) : NaN;
  const lng = centerMatch ? Number(centerMatch[2]) : NaN;
  const zoom = zoomMatch ? Number(zoomMatch[1]) : NaN;

  const cleanedMarkdown = content
    .replace(/\*\*Map focus\*\*\s*\n?/i, "")
    .replace(/-\s*selectedBalloonId\s*:\s*\*\*?[^\n]+\n?/i, "")
    .replace(/-\s*mapCenter\s*:\s*\*\*?[^\n]+\n?/i, "")
    .replace(/-\s*mapZoom\s*:\s*\*\*?[^\n]+\n?/i, "")
    .trim();

  return {
    mapFocus: {
      selectedBalloonId: balloonMatch?.[1]?.trim() ?? null,
      mapCenter: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
      mapZoom: Number.isFinite(zoom) ? zoom : null,
    },
    cleanedMarkdown,
  };
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/\\([*_`#[\](){}.!+-])/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function parsePipeTables(content: string): { tables: AssistantTable[]; cleanedMarkdown: string } {
  const lines = content.split("\n");
  const cleanedLines: string[] = [];
  const tables: AssistantTable[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const isTableLine = /^\s*\|.*\|\s*$/.test(line);

    if (!isTableLine) {
      cleanedLines.push(line);
      continue;
    }

    const block: string[] = [line];
    while (index + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[index + 1] ?? "")) {
      index += 1;
      block.push(lines[index] ?? "");
    }

    const rows = block
      .map((row) => row.trim())
      .filter(Boolean)
      .map((row) => row.replace(/^\|\s*/, "").replace(/\s*\|$/, ""))
      .map((row) => row.split("|").map((cell) => stripInlineMarkdown(cell.trim())));

    const contentRows = rows.filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)));

    if (contentRows.length >= 2) {
      tables.push({
        headers: contentRows[0] ?? [],
        rows: contentRows.slice(1),
      });
      cleanedLines.push("");
      continue;
    }

    cleanedLines.push(...block);
  }

  return {
    tables,
    cleanedMarkdown: cleanedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

function parseAssistantContent(content: string): ParsedAssistantContent {
  const normalized = normalizeAssistantMarkdown(content);
  const blockMatch = normalized.match(/```(?:json)?\s*([\s\S]*?(?:selectedBalloonId|mapCenter|mapZoom)[\s\S]*?)```/i);
  const blockContent = blockMatch?.[1]?.trim();
  if (blockMatch && blockContent) {
    const mapFocus = parseMapFocusObject(blockContent);
    const withoutFocusBlock = normalized.replace(blockMatch[0], "").replace(/\n{3,}/g, "\n\n").trim();
    const { tables, cleanedMarkdown } = parsePipeTables(withoutFocusBlock);
    return {
      markdown: cleanedMarkdown,
      mapFocus,
      tables,
    };
  }

  const inlineObjectMatch = normalized.match(/\{[\s\S]*?(?:"selectedBalloonId"|"mapCenter"|"mapZoom")[\s\S]*?\}/);
  const inlineObjectContent = inlineObjectMatch?.[0]?.trim();
  if (inlineObjectContent) {
    const mapFocus = parseMapFocusObject(inlineObjectContent);
    if (mapFocus) {
      const withoutFocusObject = normalized.replace(inlineObjectContent, "").replace(/\n{3,}/g, "\n\n").trim();
      const { tables, cleanedMarkdown } = parsePipeTables(withoutFocusObject);
      return {
        markdown: cleanedMarkdown,
        mapFocus,
        tables,
      };
    }
  }

  const { mapFocus, cleanedMarkdown } = parseMapFocusList(normalized);
  const { tables, cleanedMarkdown: tableCleanedMarkdown } = parsePipeTables(cleanedMarkdown);
  return {
    markdown: tableCleanedMarkdown,
    mapFocus,
    tables,
  };
}

function AssistantDataTable({ table }: { table: AssistantTable }) {
  return (
    <div
      style={{
        margin: "8px 0 12px",
        overflowX: "auto",
        border: "1px solid #DBEAFE",
        borderRadius: 12,
        background: "#F8FBFF",
      }}
    >
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#E0F2FE" }}>
            {table.headers.map((header, index) => (
              <th
                key={`${header}-${index}`}
                style={{
                  padding: "10px 12px",
                  textAlign: "left",
                  color: "#0F172A",
                  borderBottom: "1px solid #BFDBFE",
                  whiteSpace: "nowrap",
                }}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`}>
              {table.headers.map((_, cellIndex) => (
                <td
                  key={`cell-${rowIndex}-${cellIndex}`}
                  style={{
                    padding: "9px 12px",
                    borderBottom: rowIndex === table.rows.length - 1 ? "none" : "1px solid #E5E7EB",
                    color: "#334155",
                    verticalAlign: "top",
                  }}
                >
                  {row[cellIndex] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MapFocusCard({
  focus,
  onFocusMap,
}: {
  focus: MapFocusHint;
  onFocusMap: (focus: MapFocusHint) => void;
}) {
  return (
    <div
      style={{
        marginTop: 12,
        border: "1px solid #BFDBFE",
        background: "linear-gradient(180deg, #EFF6FF 0%, #F8FAFC 100%)",
        borderRadius: 12,
        padding: 12,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: "#1D4ED8" }}>
        Map Focus
      </div>
      <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13, color: "#334155" }}>
        <div>
          <div style={{ fontSize: 12, color: "#64748B" }}>Balloon</div>
          <div style={{ fontWeight: 600 }}>{focus.selectedBalloonId ?? "Current view"}</div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: "#64748B" }}>Zoom</div>
          <div style={{ fontWeight: 600 }}>{focus.mapZoom ?? "Default"}</div>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <div style={{ fontSize: 12, color: "#64748B" }}>Center</div>
          <div style={{ fontWeight: 600 }}>
            {focus.mapCenter ? `${focus.mapCenter.lat.toFixed(5)}, ${focus.mapCenter.lng.toFixed(5)}` : "Unchanged"}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onFocusMap(focus)}
        style={{
          marginTop: 12,
          width: "100%",
          padding: "9px 12px",
          borderRadius: 10,
          border: "none",
          background: "#2563EB",
          color: "#FFFFFF",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Focus Map
      </button>
    </div>
  );
}

const AssistantMessage = memo(function AssistantMessage({
  content,
  onFocusMap,
}: {
  content: string;
  onFocusMap: (focus: MapFocusHint) => void;
}) {
  const parsedContent = useMemo(() => parseAssistantContent(content), [content]);

  return (
    <div style={{ fontSize: 14, lineHeight: 1.65, width: "100%", overflowWrap: "anywhere" }}>
      {parsedContent.markdown && (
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
          {parsedContent.markdown}
        </ReactMarkdown>
      )}
      {parsedContent.tables.map((table, index) => (
        <AssistantDataTable key={`table-${index}`} table={table} />
      ))}
      {parsedContent.mapFocus && <MapFocusCard focus={parsedContent.mapFocus} onFocusMap={onFocusMap} />}
    </div>
  );
});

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

async function fetchAssistantReply(
  messages: DisplayMessage[],
  signal: AbortSignal,
  headers: Record<string, string>,
): Promise<string> {
  const response = await fetch(`${getApiBaseUrl()}/api/chat`, {
    method: "POST",
    headers,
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
    let errorMessage = `HTTP ${response.status}`;

    if (errorBody) {
      try {
        const parsed = JSON.parse(errorBody) as { error?: unknown; message?: unknown };
        errorMessage = String(parsed.message ?? parsed.error ?? errorBody);
      } catch {
        errorMessage = errorBody;
      }
    }

    throw new Error(errorMessage);
  }

  const payload = (await response.json()) as { reply?: unknown };
  return stringifyMessageContent(payload.reply).trim();
}

export function AgentSidebar() {
  const workloadClient = useWorkloadClient();
  const { selectBalloon, focusMap } = useFleetActions();
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  function scrollConversationToBottom() {
    const container = messagesContainerRef.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "auto",
    });
  }

  useEffect(() => {
    const frame = requestAnimationFrame(scrollConversationToBottom);
    const timeout = window.setTimeout(scrollConversationToBottom, 120);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [messages, isLoading]);

  const handleFocusMap = useCallback((focus: MapFocusHint) => {
    if (focus.selectedBalloonId) {
      selectBalloon(focus.selectedBalloonId);
      return;
    }
    if (focus.mapCenter && focus.mapZoom != null) {
      focusMap(focus.mapCenter, focus.mapZoom);
    }
  }, [focusMap, selectBalloon]);

  function createMessageId() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  async function handleSend() {
    if (isLoading) {
      return;
    }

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
      const token = await getFabricToken(workloadClient);
      const reply = await fetchAssistantReply(nextMessages, controller.signal, authHeaders(token));
      const parsedReply = parseAssistantContent(reply);
      if (parsedReply.mapFocus) {
        handleFocusMap(parsedReply.mapFocus);
      }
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
      setSendError(error instanceof Error && error.message ? error.message : "The assistant could not process the message.");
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
        ref={messagesContainerRef}
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflowY: "auto",
          overflowX: "hidden",
          padding: "16px 16px 24px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          scrollBehavior: "auto",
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
              maxWidth: message.role === "assistant" ? "100%" : "85%",
              width: "auto",
              background: message.role === "user" ? "#1D4ED8" : "#FFFFFF",
              color: message.role === "user" ? "#FFFFFF" : "#111827",
              border: message.role === "user" ? "none" : "1px solid #E5E7EB",
              borderRadius: 14,
              padding: "10px 12px",
              whiteSpace: message.role === "user" ? "pre-wrap" : "normal",
              wordBreak: "break-word",
              overflow: "visible",
              boxSizing: "border-box",
              boxShadow: message.role === "user" ? "0 6px 20px rgba(29,78,216,0.18)" : "0 2px 10px rgba(15,23,42,0.06)",
            }}
          >
            {message.role === "assistant" ? (
              <AssistantMessage content={message.content || "…"} onFocusMap={handleFocusMap} />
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

        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!isLoading) {
            void handleSend();
          }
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
              if (!isLoading) {
                void handleSend();
              }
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
              disabled={!draft.trim() || isLoading}
              style={{
                border: "none",
                background: !draft.trim() || isLoading ? "#93C5FD" : "#2563EB",
                color: "#FFFFFF",
                borderRadius: 10,
                padding: "8px 14px",
                cursor: !draft.trim() || isLoading ? "not-allowed" : "pointer",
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
