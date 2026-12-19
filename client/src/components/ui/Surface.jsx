export function Surface({
  as: Element = "div",
  children,
  className = "",
  padding = "regular",
  ...props
}) {
  return (
    <Element
      className={["surface", `surface--${padding}`, className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </Element>
  );
}
