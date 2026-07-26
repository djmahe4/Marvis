import React from 'react';

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Thin wrapper around the existing `.input-glass` class. */
export const Textarea: React.FC<TextareaProps> = ({ className = '', ...rest }) => (
  <textarea className={`input-glass ${className}`} {...rest} />
);

export default Textarea;
