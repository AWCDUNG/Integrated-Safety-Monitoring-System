// src/components/ui/Button.jsx
import React from 'react';

const variants = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm font-medium',
  secondary: 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 shadow-sm font-medium',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm font-medium',
};

export default function Button({ variant = 'primary', className = '', children, ...props }) {
  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
