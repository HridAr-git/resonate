import type { ComponentPropsWithoutRef } from 'react';

export function ButtonLink({ className = '', children, ...props }: ComponentPropsWithoutRef<'a'>) {
  return (
    <a {...props} className={`button-link ${className}`}>
      {children}
    </a>
  );
}

export function Pill({ className = '', ...props }: ComponentPropsWithoutRef<'span'>) {
  return <span {...props} className={`pill ${className}`} />;
}

export function PromptCard({ className = '', ...props }: ComponentPropsWithoutRef<'blockquote'>) {
  return <blockquote {...props} className={`prompt-card ${className}`} />;
}
