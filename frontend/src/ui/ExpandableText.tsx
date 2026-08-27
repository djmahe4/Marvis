import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface ExpandableTextProps {
  text: string;
  maxChars?: number;
  className?: string;
  expandedClassName?: string;
}

export const ExpandableText: React.FC<ExpandableTextProps> = ({
  text,
  maxChars = 280,
  className = '',
  expandedClassName = '',
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!text) return null;
  if (text.length <= maxChars) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={expanded ? expandedClassName : className}>
      {expanded ? text : `${text.slice(0, maxChars)}… `}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((prev) => !prev);
        }}
        className="inline-flex items-center gap-0.5 text-xs text-purple-400 hover:text-purple-300 ml-1 font-medium underline decoration-dotted cursor-pointer"
      >
        {expanded ? (
          <>
            Show less <ChevronUp className="w-3 h-3 inline" />
          </>
        ) : (
          <>
            Click to expand <ChevronDown className="w-3 h-3 inline" />
          </>
        )}
      </button>
    </span>
  );
};

export default ExpandableText;
