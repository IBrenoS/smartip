import type { HTMLAttributes, ReactNode } from "react";

export type AxisAlertKind = "information" | "success" | "warning" | "error";

const DEFAULT_TITLES: Record<AxisAlertKind, string> = {
  information: "Informação",
  success: "Concluído",
  warning: "Limitação",
  error: "Erro",
};

export interface AxisAlertProps extends HTMLAttributes<HTMLDivElement> {
  kind?: AxisAlertKind;
  title?: string;
  bordered?: boolean;
  children: ReactNode;
}

export function AxisAlert({
  kind = "information",
  title,
  bordered = false,
  className = "",
  children,
  ...rest
}: AxisAlertProps) {
  const resolvedTitle = title ?? DEFAULT_TITLES[kind];
  const role = kind === "warning" || kind === "error" ? "alert" : "status";

  return (
    <div
      role={role}
      className={`axis-alert axis-alert--${kind} ${bordered ? "axis-surface--bordered" : ""} ${className}`.trim()}
      {...rest}
    >
      <div className="axis-alert__header axis-text-label">
        <span aria-hidden="true" className="axis-alert__dot" />
        <span>{resolvedTitle}</span>
      </div>
      <div className="axis-alert__message axis-text-body-small">{children}</div>
    </div>
  );
}
