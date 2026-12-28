import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage } from '../types/chess.ts';

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ChatPanel({ messages, onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="flex min-h-[260px] flex-1 flex-col rounded-xl border border-white/8 bg-[#18191D]">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
        <span className="text-sm font-semibold text-[#F2EFE9]">Чат комнаты</span>
        <span className="font-mono text-xs tabular-nums text-[#8F939D]">
          {messages.filter((m) => m.senderColor !== 'system').length} сообщ.
        </span>
      </div>

      <div
        ref={listRef}
        className="lounge-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3 text-sm"
        style={{ maxHeight: '340px', minHeight: '180px' }}
      >
        {messages.map((msg) => {
          if (msg.senderColor === 'system') {
            return (
              <div
                key={msg.id}
                className="py-0.5 text-center text-xs leading-relaxed text-[#9A9389]"
              >
                {msg.text}
              </div>
            );
          }

          const isWhite = msg.senderColor === 'w';
          const isBot = Boolean(msg.isBot);
          return (
            <div key={msg.id} className="space-y-0.5">
              <div className="flex items-center gap-2">
                {isBot ? (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                    <img
                      src="/assets/aistudio/IMG_2006_a8d0b45c.png"
                      alt="ChatGPT"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </span>
                ) : (
                  <span
                    className="inline-block h-2 w-2 rounded-sm border border-white/20"
                    style={{ backgroundColor: isWhite ? '#F2EFE9' : '#23252B' }}
                    aria-hidden="true"
                  />
                )}
                <span className={`text-xs font-semibold ${isBot ? 'text-emerald-300' : 'text-[#E6E0D6]'}`}>
                  {msg.senderName}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#6E727C]">
                  {formatTime(msg.timestamp)}
                </span>
              </div>
              <p
                className={`break-words pl-4 text-[13.5px] leading-snug ${
                  isBot ? 'font-medium text-red-200' : 'text-[#D6D3CE]'
                }`}
              >
                {msg.text}
              </p>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-white/8 p-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={400}
          placeholder="Написать сообщение..."
          className="h-10 flex-1 rounded-lg border border-white/10 bg-[#121316] px-3 text-sm text-[#F2EFE9] placeholder-[#6E727C] focus:border-[#C69B56] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Отправить сообщение"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#C69B56] text-[#14110C] transition-colors hover:bg-[#D5AD69] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
