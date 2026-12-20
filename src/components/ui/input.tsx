import type { InputHTMLAttributes, SelectHTMLAttributes } from "react";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return <input {...props} className={["bj-input", className].filter(Boolean).join(" ")} />;
}

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, ...props }: SelectProps) {
  return <select {...props} className={["bj-select", className].filter(Boolean).join(" ")} />;
}
