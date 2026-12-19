import { useState } from "react";

export function UserAvatar({ size = "medium", user }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const name = user?.name?.trim() || user?.email?.trim() || "User";
  const initials = name.charAt(0).toUpperCase();
  const avatarUrl = user?.avatarUrl;
  const showImage = avatarUrl && failedUrl !== avatarUrl;

  return (
    <span aria-hidden="true" className={`user-avatar user-avatar--${size}`}>
      {showImage ? (
        <img
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          src={avatarUrl}
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
