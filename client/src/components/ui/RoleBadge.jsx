export function RoleBadge({ role, size = "medium" }) {
  const labels = {
    owner: "Owner",
    admin: "Admin",
    member: "Member",
    viewer: "Viewer",
  };

  return (
    <span
      className={["role-badge", `role-badge--${role}`, `role-badge--${size}`]
        .filter(Boolean)
        .join(" ")}
    >
      {labels[role] || role}
    </span>
  );
}
