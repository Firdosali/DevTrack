import { useCallback, useEffect, useState } from "react";
import { updateProfile as saveProfile, getProfile } from "../api/users";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";
import { TextField } from "../components/ui/TextField";
import { UserAvatar } from "../components/ui/UserAvatar";
import { useAuth } from "../contexts/use-auth";

const MAX_NAME_LENGTH = 100;
const MAX_AVATAR_URL_LENGTH = 2048;

function validateName(value) {
  const normalized = value.trim();
  if (!normalized) {
    return "Name is required.";
  }
  if (normalized.length > MAX_NAME_LENGTH) {
    return `Name must be at most ${MAX_NAME_LENGTH} characters long.`;
  }
  return null;
}

function validateAvatarUrl(value) {
  const normalized = value.trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length > MAX_AVATAR_URL_LENGTH) {
    return `Avatar URL must be at most ${MAX_AVATAR_URL_LENGTH} characters.`;
  }

  try {
    const parsedUrl = new URL(normalized);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return "Avatar URL must use http or https.";
    }
  } catch {
    return "Avatar URL must be a valid URL.";
  }

  return null;
}

function formatAccountDate(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
}

export default function Profile() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [nameError, setNameError] = useState(null);
  const [avatarUrlError, setAvatarUrlError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchProfile = useCallback(async () => {
    const response = await getProfile();
    if (!response?.data) {
      throw new Error("The profile response was incomplete.");
    }
    return response.data;
  }, []);

  const applyProfile = useCallback((nextProfile) => {
    setProfile(nextProfile);
    setName(nextProfile.name);
    setAvatarUrl(nextProfile.avatarUrl || "");
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      applyProfile(await fetchProfile());
    } catch (error) {
      setLoadError(error.message || "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }, [applyProfile, fetchProfile]);

  useEffect(() => {
    let active = true;

    fetchProfile()
      .then((nextProfile) => {
        if (active) {
          applyProfile(nextProfile);
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(error.message || "Unable to load your profile.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [applyProfile, fetchProfile]);

  function handleNameChange(event) {
    const nextName = event.target.value;
    setName(nextName);
    setNameError(validateName(nextName));
    setSubmitError(null);
    setSuccessMessage(null);
  }

  function handleAvatarUrlChange(event) {
    const nextAvatarUrl = event.target.value;
    setAvatarUrl(nextAvatarUrl);
    setAvatarUrlError(validateAvatarUrl(nextAvatarUrl));
    setSubmitError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextNameError = validateName(name);
    const nextAvatarUrlError = validateAvatarUrl(avatarUrl);
    setNameError(nextNameError);
    setAvatarUrlError(nextAvatarUrlError);
    setSubmitError(null);
    setSuccessMessage(null);

    if (nextNameError || nextAvatarUrlError || !profile) {
      return;
    }

    const normalizedName = name.trim();
    const normalizedAvatarUrl = avatarUrl.trim() || null;
    const updates = {};
    if (normalizedName !== profile.name) {
      updates.name = normalizedName;
    }
    if (normalizedAvatarUrl !== profile.avatarUrl) {
      updates.avatarUrl = normalizedAvatarUrl;
    }

    if (Object.keys(updates).length === 0) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await saveProfile(updates);
      if (!response?.data) {
        throw new Error("The profile update response was incomplete.");
      }
      setProfile(response.data);
      setName(response.data.name);
      setAvatarUrl(response.data.avatarUrl || "");
      updateUser(response.data);
      setSuccessMessage("Your profile has been updated.");
    } catch (error) {
      setSubmitError(error.message || "Unable to update your profile.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Surface className="profile-page" padding="regular">
        <LoadingState label="Loading your profile" lines={3} />
      </Surface>
    );
  }

  if (loadError || !profile) {
    return (
      <Surface className="profile-page" padding="regular">
        <EmptyState
          action={
            <Button onClick={loadProfile} size="large" variant="primary">
              Try again
            </Button>
          }
          description={
            <span role="alert">
              {loadError || "Your profile could not be found."}
            </span>
          }
          title="Unable to load your profile"
        />
      </Surface>
    );
  }

  const hasChanges =
    name.trim() !== profile.name ||
    (avatarUrl.trim() || null) !== profile.avatarUrl;

  return (
    <div className="profile-page">
      <header className="profile-page__header">
        <p className="eyebrow">
          <span aria-hidden="true" className="eyebrow__line" />
          Your account
        </p>
        <h1 className="profile-page__title">Profile &amp; settings</h1>
        <p className="profile-page__intro">
          Keep your details current so your team knows who is behind the work.
        </p>
      </header>

      <Surface className="profile-panel" padding="regular">
        <div className="profile-overview">
          <UserAvatar size="large" user={profile} />
          <div className="profile-overview__text">
            <h2>{profile.name}</h2>
            <p>{profile.email}</p>
          </div>
          <span aria-hidden="true" className="profile-overview__accent" />
        </div>

        <form className="profile-form" noValidate onSubmit={handleSubmit}>
          <div className="profile-form__fields">
            <TextField
              autoComplete="name"
              error={nameError}
              id="profile-name"
              label="Name"
              name="name"
              required
              value={name}
              onChange={handleNameChange}
            />
            <TextField
              autoComplete="email"
              id="profile-email"
              label="Email"
              name="email"
              readOnly
              type="email"
              value={profile.email}
            />
            <TextField
              autoComplete="url"
              error={avatarUrlError}
              hint="Use an HTTP(S) image URL, or clear this field to remove your avatar."
              id="profile-avatar-url"
              label="Avatar URL"
              name="avatarUrl"
              type="url"
              value={avatarUrl}
              onChange={handleAvatarUrlChange}
            />
          </div>

          <div className="profile-account-info">
            <span className="profile-account-info__label">Member since</span>
            <span>{formatAccountDate(profile.createdAt)}</span>
          </div>

          {submitError && (
            <p
              className="profile-form__message profile-form__message--error"
              role="alert"
            >
              {submitError}
            </p>
          )}
          {successMessage && (
            <p
              className="profile-form__message profile-form__message--success"
              role="status"
            >
              {successMessage}
            </p>
          )}

          <div className="profile-form__actions">
            <Button
              disabled={submitting || !hasChanges}
              size="large"
              type="submit"
              variant="primary"
            >
              {submitting ? "Saving profile…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Surface>
    </div>
  );
}
