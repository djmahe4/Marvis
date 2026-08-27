import React from 'react';

interface MarkdownProps {
  text: string;
  className?: string;
}

// Inline spans: **bold**, *italic*, `code`, [label](url) -- in that priority
// order so `**[x](y)**` doesn't get eaten by the code/link patterns first.
const INLINE_RE = /(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE_RE);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 3) {
      return <strong key={key} className="font-semibold text-gray-100">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      return (
        <code key={key} className="px-1 py-0.5 rounded bg-black/40 text-teal-300 text-[0.85em] font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const rawHref = linkMatch[2].trim();
      const isSafeUrl = /^(https?:\/\/|mailto:|\/(?!\/)|\#|wiki:\/\/)/i.test(rawHref) && !/^[\s\x00-\x1f]*javascript:/i.test(rawHref) && !/^[\s\x00-\x1f]*data:/i.test(rawHref);

      if (!isSafeUrl) {
        return <span key={key} className="text-gray-300 font-medium">{linkMatch[1]}</span>;
      }

      return (
        <a
          key={key}
          href={rawHref}
          target={rawHref.startsWith('http') ? '_blank' : undefined}
          rel={rawHref.startsWith('http') ? 'noopener noreferrer' : undefined}
          className="text-purple-400 hover:underline"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

/** Minimal, dependency-free markdown renderer: headings, bold/italic/inline
 * code/links, fenced code blocks, bullet/numbered lists, blockquotes,
 * paragraphs. Covers what LLM chat responses actually use -- not a full
 * CommonMark implementation. */
export const Markdown: React.FC<MarkdownProps> = ({ text, className }) => {
  if (!text) return null;

  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let listBuffer: { ordered: boolean; text: string }[] = [];

  const flushList = () => {
    if (listBuffer.length === 0) return;
    const ordered = listBuffer[0].ordered;
    const Tag = ordered ? 'ol' : 'ul';
    blocks.push(
      <Tag key={`list-${blocks.length}`} className={ordered ? 'list-decimal ml-5 my-1 space-y-0.5' : 'list-disc ml-5 my-1 space-y-0.5'}>
        {listBuffer.map((item, idx) => (
          <li key={idx} className="text-sm">{renderInline(item.text, `li-${blocks.length}-${idx}`)}</li>
        ))}
      </Tag>
    );
    listBuffer = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushList();
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push(
        <pre key={`code-${blocks.length}`} className="bg-black/50 rounded-lg p-3 my-2 overflow-x-auto text-xs">
          <code className="font-mono text-gray-200">{codeLines.join('\n')}</code>
        </pre>
      );
      if (lang) void lang; // language tag not syntax-highlighted, kept for future use
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const HeadingTag = (`h${Math.min(level + 2, 6)}`) as 'h3' | 'h4' | 'h5';
      const sizeClass = level === 1 ? 'text-lg font-bold' : level === 2 ? 'text-base font-semibold' : 'text-sm font-semibold';
      blocks.push(
        <HeadingTag key={`h-${blocks.length}`} className={`${sizeClass} text-gray-100 mt-2 mb-1`}>
          {renderInline(headingMatch[2], `h-${blocks.length}`)}
        </HeadingTag>
      );
      i++;
      continue;
    }

    const bulletMatch = /^[-*]\s+(.*)$/.exec(trimmed);
    const numberedMatch = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (bulletMatch || numberedMatch) {
      listBuffer.push({ ordered: !!numberedMatch, text: (bulletMatch ?? numberedMatch)![1] });
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushList();
      blocks.push(
        <blockquote key={`q-${blocks.length}`} className="pl-3 border-l-2 border-purple-500/40 text-sm italic text-gray-400 my-1">
          {renderInline(trimmed.replace(/^>\s?/, ''), `q-${blocks.length}`)}
        </blockquote>
      );
      i++;
      continue;
    }

    if (!trimmed) {
      flushList();
      i++;
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${blocks.length}`} className="text-sm leading-relaxed my-1">
        {renderInline(line, `p-${blocks.length}`)}
      </p>
    );
    i++;
  }
  flushList();

  return <div className={className}>{blocks}</div>;
};

export default Markdown;
