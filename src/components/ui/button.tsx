import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "success" | "warning" | "danger" | "ghost";
export type ButtonSize = "default" | "small" | "large";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingLabel?: string;
};

function classes(...values: Array<string | undefined | false>) {
  return values.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  size = "default",
  loading = false,
  loadingLabel,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes("bj-button", `bj-button--${variant}`, `bj-button--${size}`, loading && "is-loading", className)}
    >
      {loading && <span className="bj-button__spinner" aria-hidden="true" />}
      <span className="bj-button__label">{loading ? loadingLabel ?? children : children}</span>
    </button>
  );
}

export type IconButtonProps = Omit<ButtonProps, "children" | "size"> & {
  label: string;
  icon: ReactNode;
};

export function IconButton({ label, icon, variant = "ghost", className, ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      variant={variant}
      size="default"
      title={label}
      aria-label={label}
      className={classes("bj-icon-button", className)}
    >
      {icon}
    </Button>
  );
}
