import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'glass';
}

/** Thin wrapper around the existing `.btn-primary` / `.btn-glass` classes. */
export const Button: React.FC<ButtonProps> = ({ variant = 'glass', className = '', children, ...rest }) => (
  <button className={`${variant === 'primary' ? 'btn-primary' : 'btn-glass'} px-4 py-2 ${className}`} {...rest}>
    {children}
  </button>
);

export default Button;
