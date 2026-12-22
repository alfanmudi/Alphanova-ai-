import { useState, type ReactNode } from 'react';
import { Check, Code2, Copy } from 'lucide-react';

interface MessageContentProps {
  content: string;
  copyLabel: string;
  copiedLabel: string;
  onOpenCanvas?: (doc: { title: string; docLanguage: string; content: string }) => void;
}

function isSafeHref(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  );
}

function renderInlineFormatting(text: string): ReactNode[] {
  const pattern =
    /(`[^`]+`|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.86em] px-1.5 py-0.5 rounded bg-slate-900/8 dark:bg-white/12 text-[#1D4ED8] dark:text-[#7DD3FC]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <strong key={idx} className="font-semibold italic text-slate-950 dark:text-white">
          {part.slice(3, -3)}
        </strong>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return (
        <del key={idx} className="opacity-75">
          {part.slice(2, -2)}
        </del>
      );
    }

    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, rawHref] = linkMatch;
      if (isSafeHref(rawHref)) {
        return (
          <a
            key={idx}
            href={rawHref.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#2563EB] dark:text-[#60A5FA] underline decoration-[#3978F6]/50 hover:decoration-[#3978F6] underline-offset-2 font-medium break-all"
          >
            {label}
          </a>
        );
      }
      return <span key={idx}>{label}</span>;
    }

    return <span key={idx}>{part}</span>;
  });
}

function CodeBlock({
  code,
  lang,
  copyLabel,
  copiedLabel,
  onOpenCanvas,
}: {
  code: string;
  lang: string;
  copyLabel: string;
  copiedLabel: string;
  onOpenCanvas?: (doc: { title: string; docLanguage: string; content: string }) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write unavailable
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-300/60 dark:border-white/12 bg-[#050B18]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-white/10 bg-[#0A152C]">
        <span className="font-mono text-xs text-slate-300">{lang || 'code'}</span>
        <div className="flex items-center gap-1">
          {onOpenCanvas && (
            <button
              type="button"
              onClick={() =>
                onOpenCanvas({
                  title: `${(lang || 'code').toUpperCase()} Canvas`,
                  docLanguage: lang || 'text',
                  content: code,
                })
              }
              className="min-h-[30px] px-2 py-1 rounded-md text-xs font-medium text-[#7DD3FC] hover:text-white hover:bg-white/10 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{['html', 'htm', 'svg'].includes(lang.toLowerCase()) ? 'Preview' : 'Canvas'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#19BFA5]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? copiedLabel : copyLabel}</span>
          </button>
        </div>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function splitTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cleaned = line.trim();
  if (!cleaned.includes('-')) return false;
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(cleaned);
}

function renderTable(lines: string[], key: string) {
  const headerCells = splitTableRow(lines[0]);
  const alignRow = splitTableRow(lines[1]);
  const alignments = alignRow.map((cell) => {
    const trimmed = cell.trim();
    if (trimmed.startsWith(':') && trimmed.endsWith(':')) return 'text-center';
    if (trimmed.endsWith(':')) return 'text-right';
    return 'text-left';
  });
  const bodyRows = lines.slice(2).map(splitTableRow);

  return (
    <div
      key={key}
      className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1430]"
    >
      <table className="w-full min-w-[360px] border-collapse text-sm tabular-nums">
        <thead>
          <tr className="bg-slate-100 dark:bg-[#101F44] border-b border-slate-200 dark:border-white/15">
            {headerCells.map((cell, ci) => (
              <th
                key={ci}
                className={`px-3.5 py-2.5 font-display font-semibold text-slate-900 dark:text-white whitespace-nowrap ${
                  alignments[ci] ?? 'text-left'
                }`}
              >
                {renderInlineFormatting(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
          {bodyRows.map((row, ri) => (
            <tr
              key={ri}
              className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              {headerCells.map((_, ci) => (
                <td
                  key={ci}
                  className={`px-3.5 py-2.5 text-slate-800 dark:text-slate-100 ${
                    alignments[ci] ?? 'text-left'
                  }`}
                >
                  {renderInlineFormatting(row[ci] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MessageContent({
  content,
  copyLabel,
  copiedLabel,
  onOpenCanvas,
}: MessageContentProps) {
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-[0.95rem] leading-relaxed text-slate-900 dark:text-slate-100 break-words">
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const lang = firstNewline >= 0 ? inner.slice(0, firstNewline).trim() : '';
          const code = firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner;
          return (
            <CodeBlock
              key={segIdx}
              code={code.trimEnd()}
              lang={lang}
              copyLabel={copyLabel}
              copiedLabel={copiedLabel}
              onOpenCanvas={onOpenCanvas}
            />
          );
        }

        // Split by blank lines while keeping single-newline blocks intact
        const blocks = segment
          .split(/\n{2,}/)
          .map((b) => b.trim())
          .filter(Boolean);

        return blocks.map((block, blockIdx) => {
          const key = `${segIdx}-${blockIdx}`;
          const lines = block.split('\n');

          // Horizontal rule
          if (lines.length === 1 && /^(-{3,}|\*{3,}|_{3,})$/.test(lines[0].trim())) {
            return <hr key={key} className="border-slate-200 dark:border-white/15 my-3" />;
          }

          // Markdown table (header row + separator row + >=1 rows)
          if (
            lines.length >= 2 &&
            lines[0].includes('|') &&
            isTableSeparator(lines[1])
          ) {
            return renderTable(lines, key);
          }

          // Blockquote
          if (lines.every((l) => l.trim().startsWith('>'))) {
            const quoteText = lines.map((l) => l.trim().replace(/^>\s?/, '')).join('\n');
            return (
              <blockquote
                key={key}
                className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/[0.05] px-4 py-3 text-slate-700 dark:text-slate-200 italic whitespace-pre-wrap"
              >
                {renderInlineFormatting(quoteText)}
              </blockquote>
            );
          }

          // Task list (- [ ] / - [x])
          if (lines.every((l) => /^[-*]\s+\[[ xX]\]\s+/.test(l.trim()))) {
            return (
              <ul key={key} className="space-y-1.5 pl-1">
                {lines.map((line, liIdx) => {
                  const trimmed = line.trim();
                  const checked = /^[-*]\s+\[[xX]\]/.test(trimmed);
                  const text = trimmed.replace(/^[-*]\s+\[[ xX]\]\s+/, '');
                  return (
                    <li key={liIdx} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`mt-1 w-4 h-4 rounded flex items-center justify-center shrink-0 text-[10px] border ${
                          checked
                            ? 'bg-[#19BFA5] border-[#19BFA5] text-white'
                            : 'border-slate-400 dark:border-white/30'
                        }`}
                      >
                        {checked ? '✓' : ''}
                      </span>
                      <span className={checked ? 'line-through opacity-70' : ''}>
                        {renderInlineFormatting(text)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            );
          }

          // Unordered list
          if (lines.every((l) => /^[-*•]\s+/.test(l.trim()))) {
            return (
              <ul
                key={key}
                className="list-disc pl-5 space-y-1.5 text-slate-900 dark:text-slate-100"
              >
                {lines.map((line, liIdx) => (
                  <li key={liIdx}>
                    {renderInlineFormatting(line.trim().replace(/^[-*•]\s+/, ''))}
                  </li>
                ))}
              </ul>
            );
          }

          // Ordered list
          if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
            return (
              <ol
                key={key}
                className="list-decimal pl-5 space-y-1.5 text-slate-900 dark:text-slate-100"
              >
                {lines.map((line, liIdx) => (
                  <li key={liIdx}>
                    {renderInlineFormatting(line.trim().replace(/^\d+\.\s+/, ''))}
                  </li>
                ))}
              </ol>
            );
          }

          // Headings (H1-H4)
          const headingMatch =
            lines.length === 1 ? lines[0].match(/^(#{1,4})\s+(.+)$/) : null;
          if (headingMatch) {
            const level = headingMatch[1].length;
            const headingText = headingMatch[2];
            const sizeClass =
              level === 1
                ? 'text-xl font-bold'
                : level === 2
                ? 'text-lg font-bold'
                : level === 3
                ? 'text-base font-semibold'
                : 'text-sm font-semibold';
            return (
              <h4
                key={key}
                className={`font-display ${sizeClass} text-slate-950 dark:text-white pt-1.5`}
              >
                {renderInlineFormatting(headingText)}
              </h4>
            );
          }

          return (
            <p key={key} className="whitespace-pre-wrap">
              {renderInlineFormatting(block)}
            </p>
          );
        });
      })}
    </div>
  );
}
