export function Button({
  children,
  className = "",
  disabled = false,
  size = "medium",
  variant = "primary",
  type = "button",
  ...props
}) {
  const classes = ["button", `button--${variant}`, `button--${size}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <button className={classes} disabled={disabled} type={type} {...props}>
      {children}
    </button>
  );
}
