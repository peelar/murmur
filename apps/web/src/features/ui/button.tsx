import { Button as BaseButton } from "@base-ui/react/button";
import type { ReactNode } from "react";

import styles from "./button.module.css";

export type ButtonTone = "danger" | "outline" | "primary" | "quiet";

export interface ButtonProps extends Omit<BaseButton.Props, "className"> {
  readonly className?: string | undefined;
  readonly size?: "md" | "small" | undefined;
  readonly tone?: ButtonTone | undefined;
}

const classes = (...names: readonly (string | false | undefined)[]) =>
  names.filter(Boolean).join(" ");

export const Button = ({
  className,
  size = "md",
  tone = "quiet",
  ...props
}: ButtonProps) => (
  <BaseButton
    className={classes(
      styles.button,
      styles[tone],
      size === "small" && styles.small,
      className
    )}
    {...props}
  />
);

export interface IconButtonProps extends Omit<ButtonProps, "children"> {
  readonly icon: ReactNode;
  readonly label: string;
}

export const IconButton = ({
  className,
  icon,
  label,
  ...props
}: IconButtonProps) => (
  <Button
    aria-label={label}
    className={classes(styles.icon, className)}
    title={label}
    {...props}
  >
    {icon}
  </Button>
);
