import React from 'react';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/** Thin wrapper around the existing `.input-glass` class. */
export const Select: React.FC<SelectProps> = ({ className = '', children, ...rest }) => (
  <select className={`input-glass ${className}`} {...rest}>
    {children}
  </select>
);

export default Select;
