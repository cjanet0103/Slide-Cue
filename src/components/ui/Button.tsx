import type { ComponentProps } from "react";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "utility" | "ghost" | "soft" | "accept" | "danger" | "ai";

interface Props extends ComponentProps<"button"> {
  variant?: Variant;
}

export function Button({ variant = "utility", className, type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={[styles.button, styles[variant], className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
}

export const buttonClass = (variant: Variant = "utility") => `${styles.button} ${styles[variant]}`;
