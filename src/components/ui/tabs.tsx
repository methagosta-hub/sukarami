import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export type TabAppearance = "tabs" | "segmented" | "choices";
export type TabButtonAppearance = "tab" | "segmented" | "choice";

type TabListProps = HTMLAttributes<HTMLDivElement> & {
  label: string;
  appearance?: TabAppearance;
};

export function TabList({ label, appearance = "tabs", className, children, role, ...props }: TabListProps) {
  const classes = ["bj-tab-list", `bj-tab-list--${appearance}`, className].filter(Boolean).join(" ");

  return (
    <div
      {...props}
      role={role ?? (appearance === "tabs" ? "tablist" : "group")}
      aria-label={label}
      className={classes}
    >
      {children}
    </div>
  );
}

type TabProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "type"> & {
  active: boolean;
  appearance?: TabButtonAppearance;
  icon?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
};

export function Tab({ active, appearance = "tab", icon, badge, className, children, ...props }: TabProps) {
  const classes = ["bj-tab", `bj-tab--${appearance}`, active && "is-active", className].filter(Boolean).join(" ");

  return (
    <button
      {...props}
      type="button"
      role={appearance === "tab" ? "tab" : undefined}
      aria-selected={appearance === "tab" ? active : undefined}
      aria-pressed={appearance === "tab" ? undefined : active}
      className={classes}
    >
      {icon && <span className="bj-tab__icon" aria-hidden="true">{icon}</span>}
      <span className="bj-tab__label">{children}</span>
      {badge !== undefined && badge !== null && <span className="bj-tab__badge">{badge}</span>}
    </button>
  );
}
