import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Matches **bold**, `code`, or *italic*
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#111B21] dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#0B6E5C] dark:text-[#7CD7C3] font-mono text-[12.5px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden bg-[#0F172A] text-slate-100 border border-slate-700/60">
      <div className="px-3 py-1.5 bg-slate-800/90 flex items-center justify-between text-[11px] text-slate-300">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] leading-relaxed font-mono quiet-scroll">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Safe React renderer for assistant markdown output (no raw HTML injection).
 */
export function AiMessageContent({ text }: { text: string }) {
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-[14px] leading-relaxed break-words">
      {parts.map((part, pIdx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const firstNl = inner.indexOf('\n');
          const language = firstNl > -1 ? inner.slice(0, firstNl).trim() : '';
          const code = firstNl > -1 ? inner.slice(firstNl + 1).replace(/\n$/, '') : inner.trim();
          return <CodeBlock key={`code-${pIdx}`} code={code} language={language} />;
        }

        const lines = part.split('\n');
        const blocks: ReactNode[] = [];
        let listItems: string[] = [];
        let listType: 'ul' | 'ol' | null = null;

        const flushList = (key: string) => {
          if (!listType || listItems.length === 0) return;
          if (listType === 'ul') {
            blocks.push(
              <ul key={key} className="list-disc pl-5 space-y-1">
                {listItems.map((item, idx) => (
                  <li key={`${key}-${idx}`}>{renderInline(item, `${key}-${idx}`)}</li>
                ))}
              </ul>,
            );
          } else {
            blocks.push(
              <ol key={key} className="list-decimal pl-5 space-y-1">
                {listItems.map((item, idx) => (
                  <li key={`${key}-${idx}`}>{renderInline(item, `${key}-${idx}`)}</li>
                ))}
              </ol>,
            );
          }
          listItems = [];
          listType = null;
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trimEnd();
          const trimmed = line.trim();
          if (!trimmed) {
            flushList(`list-${pIdx}-${lIdx}`);
            return;
          }

          const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
          const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
          const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);

          if (ulMatch) {
            if (listType && listType !== 'ul') flushList(`list-${pIdx}-${lIdx}`);
            listType = 'ul';
            listItems.push(ulMatch[1]);
          } else if (olMatch) {
            if (listType && listType !== 'ol') flushList(`list-${pIdx}-${lIdx}`);
            listType = 'ol';
            listItems.push(olMatch[1]);
          } else if (headingMatch) {
            flushList(`list-${pIdx}-${lIdx}`);
            blocks.push(
              <div
                key={`h-${pIdx}-${lIdx}`}
                className="font-semibold text-[14.5px] text-[#111B21] dark:text-white pt-1"
              >
                {renderInline(headingMatch[1], `h-${pIdx}-${lIdx}`)}
              </div>,
            );
          } else {
            flushList(`list-${pIdx}-${lIdx}`);
            blocks.push(
              <p key={`p-${pIdx}-${lIdx}`} className="whitespace-pre-wrap">
                {renderInline(line, `p-${pIdx}-${lIdx}`)}
              </p>,
            );
          }
        });
        flushList(`list-end-${pIdx}`);

        return (
          <div key={`part-${pIdx}`} className="space-y-1.5">
            {blocks}
          </div>
        );
      })}
    </div>
  );
}
