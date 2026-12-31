import React from 'react';

interface StreamingMarkdownProps {
  text: string;
  isRtl?: boolean;
  isStreaming?: boolean;
  className?: string;
}

function renderInlineMarkdown(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRx = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*\n]+)\*|(https?:\/\/[^\s<>)]+))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRx.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    if (match[2] && match[3]) {
      nodes.push(
        <a
          key={`${keyPrefix}-lnk-${tokenIdx++}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline decoration-primary/50 underline-offset-2 hover:opacity-80 break-all"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${tokenIdx++}`} className="font-bold text-foreground">
          {match[4]}
        </strong>
      );
    } else if (match[5]) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${tokenIdx++}`}
          className="rounded bg-secondary/70 px-1.5 py-0.5 font-mono text-[0.88em] text-foreground"
        >
          {match[5]}
        </code>
      );
    } else if (match[6]) {
      nodes.push(
        <em key={`${keyPrefix}-i-${tokenIdx++}`} className="italic">
          {match[6]}
        </em>
      );
    } else if (match[7]) {
      const cleanUrl = match[7].replace(/[.,!?;:]+$/, '');
      const trailing = match[7].slice(cleanUrl.length);
      nodes.push(
        <a
          key={`${keyPrefix}-url-${tokenIdx++}`}
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline decoration-primary/50 underline-offset-2 hover:opacity-80 break-all"
        >
          {cleanUrl}
        </a>
      );
      if (trailing) nodes.push(trailing);
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [line];
}

export const StreamingMarkdown: React.FC<StreamingMarkdownProps> = ({
  text,
  isRtl = false,
  isStreaming = false,
  className = '',
}) => {
  const clean = String(text || '').replace(/\r\n/g, '\n');
  const lines = clean.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; num?: string; content: string }> = [];
  let listType: 'ul' | 'ol' | null = null;
  let blockKey = 0;

  const flushList = (isLastBlock = false) => {
    if (listItems.length === 0) return;
    if (listType === 'ol') {
      blocks.push(
        <ol
          key={`ol-${blockKey++}`}
          className={`space-y-1.5 ${isRtl ? 'pr-4' : 'pl-1'} list-none`}
        >
          {listItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="font-bold text-primary shrink-0 tabular-nums">
                {item.num || `${idx + 1}.`}
              </span>
              <span className="flex-1 min-w-0">
                {renderInlineMarkdown(item.content, `oli-${blockKey}-${idx}`)}
                {isLastBlock && isStreaming && idx === listItems.length - 1 && (
                  <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-primary animate-pulse rounded-xs" />
                )}
              </span>
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="space-y-1.5 list-none">
          {listItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span className="flex-1 min-w-0">
                {renderInlineMarkdown(item.content, `uli-${blockKey}-${idx}`)}
                {isLastBlock && isStreaming && idx === listItems.length - 1 && (
                  <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-primary animate-pulse rounded-xs" />
                )}
              </span>
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    const isVeryLastLine = i === lines.length - 1;

    if (!trimmed) {
      flushList(false);
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(false);
      const level = headingMatch[1].length;
      blocks.push(
        <div
          key={`h-${blockKey++}`}
          className={`font-display font-bold text-primary ${
            level === 1 ? 'text-base' : 'text-sm'
          } pt-1`}
        >
          {renderInlineMarkdown(headingMatch[2], `hd-${blockKey}`)}
          {isVeryLastLine && isStreaming && (
            <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-primary animate-pulse rounded-xs" />
          )}
        </div>
      );
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*]\s+|•\s*)(.+)$/);
    if (bulletMatch) {
      if (listType === 'ol') flushList(false);
      listType = 'ul';
      listItems.push({ ordered: false, content: bulletMatch[1] });
      continue;
    }

    const orderedMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
    if (orderedMatch) {
      if (listType === 'ul') flushList(false);
      listType = 'ol';
      listItems.push({ ordered: true, num: orderedMatch[1], content: orderedMatch[2] });
      continue;
    }

    flushList(false);
    blocks.push(
      <p key={`p-${blockKey++}`} className="min-w-0">
        {renderInlineMarkdown(trimmed, `p-${blockKey}`)}
        {isVeryLastLine && isStreaming && (
          <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-primary animate-pulse rounded-xs" />
        )}
      </p>
    );
  }

  flushList(true);

  if (blocks.length === 0 && isStreaming) {
    return (
      <div className={`text-sm ${isRtl ? 'leading-[2.15]' : 'leading-[1.85]'} ${className}`}>
        <span className="inline-block h-3.5 w-1.5 align-middle bg-primary animate-pulse rounded-xs" />
      </div>
    );
  }

  return (
    <div
      className={`text-sm space-y-2 ${isRtl ? 'leading-[2.15]' : 'leading-[1.85]'} ${className}`}
    >
      {blocks}
    </div>
  );
};
