import React from 'react';

interface CodeBlockProps {
  code: string;
  language?: string;
  className?: string;
}

/** Plain <pre>/<code> block styled to match the glass visual language --
 * no syntax-highlighting dependency added. */
export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language, className = '' }) => (
  <pre className={`bg-black/40 border border-white/10 rounded-lg p-3 text-xs font-mono text-gray-300 overflow-x-auto ${className}`}>
    <code data-language={language}>{code}</code>
  </pre>
);

export default CodeBlock;
