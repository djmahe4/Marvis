import React from 'react';

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/** Thin wrapper around the existing `.input-glass` class. */
export const Input: React.FC<InputProps> = ({ className = '', ...rest }) => (
  <input className={`input-glass ${className}`} {...rest} />
);

export default Input;
