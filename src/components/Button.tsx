import type { ButtonHTMLAttributes, PropsWithChildren } from 'react';

type ButtonProps = PropsWithChildren<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    fullWidth?: boolean;
  }
>;

export function Button({ fullWidth = true, children, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      style={{
        width: fullWidth ? '100%' : 'auto',
        background: '#f97316',
        color: '#fff',
        border: 'none',
        borderRadius: 12,
        padding: '12px 16px',
        fontSize: 16,
        fontWeight: 700,
        opacity: props.disabled ? 0.6 : 1
      }}
    >
      {children}
    </button>
  );
}
