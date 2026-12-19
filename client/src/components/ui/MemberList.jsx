import { useState } from "react";
import { Button } from "./Button";
import { RoleBadge } from "./RoleBadge";

function MemberRow({
  member,
  currentUserId,
  currentUserRole,
  onUpdateRole,
  onRemove,
}) {
  const [editing, setEditing] = useState(false);
  const [editRole, setEditRole] = useState(member.role);

  const isOwner = currentUserRole === "owner";
  const canManage = currentUserRole === "owner" || currentUserRole === "admin";
  const isSelf = member.userId === currentUserId;
  const editable =
    canManage && !isSelf && !(member.role === "owner" && !isOwner);
  const removable =
    canManage && !isSelf && !(member.role === "owner" && !isOwner);

  const roleOptions = isOwner
    ? ["owner", "admin", "member", "viewer"]
    : ["admin", "member", "viewer"];

  function handleRoleChange(event) {
    setEditRole(event.target.value);
  }

  async function handleSaveRole() {
    setEditing(false);
    if (onUpdateRole && editRole !== member.role) {
      await onUpdateRole(member.userId, editRole);
    }
  }

  return (
    <tr
      className="member-list__row"
      key={member.id}
      data-testid={`member-row-${member.id}`}
    >
      <td className="member-list__cell member-list__cell--member">
        <div className="member-list__identity">
          <span aria-hidden="true" className="member-list__avatar">
            {(member.user?.name || member.user?.email || "?").charAt(0)}
          </span>
          <div className="member-list__identity-text">
            <span className="member-list__name">
              {member.user?.name || member.user?.email}
            </span>
            {isSelf && <span className="member-list__self">(You)</span>}
          </div>
        </div>
      </td>
      <td className="member-list__cell">{member.user?.email || "-"}</td>
      <td className="member-list__cell">
        {editable && editing ? (
          <select
            aria-label={`Change role for ${member.user?.name || member.user?.email}`}
            className="field__input field__input--select"
            value={editRole}
            onChange={handleRoleChange}
            data-testid={`member-role-select-${member.id}`}
          >
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        ) : (
          <RoleBadge role={member.role} />
        )}
        {editable && (
          <div className="member-list__role-actions">
            <Button
              size="small"
              variant="quiet"
              onClick={() => {
                setEditRole(member.role);
                setEditing(true);
              }}
              disabled={editing}
              data-testid={`member-edit-btn-${member.id}`}
            >
              Change
            </Button>
            {editing && (
              <>
                <Button
                  size="small"
                  variant="primary"
                  onClick={handleSaveRole}
                  data-testid={`member-save-btn-${member.id}`}
                >
                  Save
                </Button>
                <Button
                  size="small"
                  variant="quiet"
                  onClick={() => setEditing(false)}
                  data-testid={`member-cancel-btn-${member.id}`}
                >
                  Cancel
                </Button>
              </>
            )}
          </div>
        )}
      </td>
      {member.role !== "owner" || isOwner ? (
        <td className="member-list__cell member-list__cell--actions">
          {removable && !isSelf && (
            <Button
              size="small"
              variant="danger"
              onClick={() => {
                if (
                  window.confirm(
                    `Remove ${member.user?.name || member.user?.email} from this project?`,
                  )
                ) {
                  onRemove(member.userId);
                }
              }}
              data-testid={`member-remove-btn-${member.id}`}
            >
              Remove
            </Button>
          )}
        </td>
      ) : null}
    </tr>
  );
}

export function MemberList({
  members = [],
  currentUserId,
  currentUserRole,
  onUpdateRole,
  onRemove,
  loading = false,
}) {
  const canManage = currentUserRole === "owner" || currentUserRole === "admin";

  if (loading) {
    return (
      <div className="member-list__loading">
        <span className="member-list__loading-label">Loading members</span>
      </div>
    );
  }

  if (members.length === 0) {
    return (
      <div className="member-list__empty">
        <p className="member-list__empty-text">No members yet.</p>
      </div>
    );
  }

  return (
    <div
      aria-label="Scrollable project members"
      className="member-list"
      role="region"
      tabIndex={0}
    >
      <table className="member-list__table" aria-label="Project members">
        <thead>
          <tr>
            <th scope="col">Member</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            {canManage && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
              onUpdateRole={onUpdateRole}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
