import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FormLayout } from "../components/auth/FormLayout";
import { TextField } from "../components/ui/TextField";
import { useAuth } from "../contexts/use-auth";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 72;
const MAX_PASSWORD_UTF8_BYTES = 72;
const MAX_NAME_LENGTH = 100;

function validateName(value) {
  if (!value || !value.trim()) {
    return "Name is required.";
  }
  if (value.trim().length > MAX_NAME_LENGTH) {
    return `Name must be at most ${MAX_NAME_LENGTH} characters long.`;
  }
  return null;
}

function validateEmail(value) {
  if (!value) {
    return "Email is required.";
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(value)) {
    return "Enter a valid email address.";
  }
  return null;
}

function validatePassword(value) {
  if (!value) {
    return "Password is required.";
  }
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (value.length > MAX_PASSWORD_LENGTH) {
    return `Password must be at most ${MAX_PASSWORD_LENGTH} characters long.`;
  }
  if (new TextEncoder().encode(value).length > MAX_PASSWORD_UTF8_BYTES) {
    return "Password must be at most 72 UTF-8 bytes long.";
  }
  return null;
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nameError, setNameError] = useState(null);
  const [emailError, setEmailError] = useState(null);
  const [passwordError, setPasswordError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleNameChange(event) {
    setName(event.target.value);
    setNameError(validateName(event.target.value));
    setSubmitError(null);
  }

  function handleEmailChange(event) {
    setEmail(event.target.value);
    setEmailError(validateEmail(event.target.value));
    setSubmitError(null);
  }

  function handlePasswordChange(event) {
    setPassword(event.target.value);
    setPasswordError(validatePassword(event.target.value));
    setSubmitError(null);
  }

  function isFormValid() {
    return !nameError && !emailError && !passwordError;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);

    const nextNameError = validateName(name);
    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setNameError(nextNameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (!isFormValid()) {
      return;
    }

    setSubmitting(true);
    try {
      await register({ name: name.trim(), email, password });
      navigate("/login");
    } catch (error) {
      setSubmitting(false);
      if (error.code === "DUPLICATE_RESOURCE") {
        setSubmitError("An account with this email already exists.");
      } else if (error.code === "VALIDATION_ERROR") {
        setSubmitError(
          error.details?.map((detail) => detail.message).join(" ") ||
            "The submitted data is invalid.",
        );
      } else {
        setSubmitError("Unable to create account. Please try again.");
      }
    }
  }

  return (
    <main className="auth-page">
      <Button
        aria-label="Back to home"
        className="auth-back"
        onClick={() => navigate("/login")}
        size="small"
        variant="quiet"
      >
        ← Back to home
      </Button>
      <FormLayout
        onSubmit={handleSubmit}
        title="Create an account"
        description="Join DevTrack. You can sign in once your account is created."
      >
        {submitError && (
          <p className="auth-error" role="alert">
            {submitError}
          </p>
        )}
        <TextField
          error={nameError}
          id="register-name"
          label="Full name"
          name="name"
          required
          value={name}
          onChange={handleNameChange}
          autoComplete="name"
        />
        <TextField
          error={emailError}
          id="register-email"
          label="Email"
          name="email"
          required
          type="email"
          value={email}
          onChange={handleEmailChange}
          autoComplete="email"
        />
        <TextField
          error={passwordError}
          id="register-password"
          label="Password"
          name="password"
          required
          type="password"
          value={password}
          onChange={handlePasswordChange}
          autoComplete="new-password"
        />
        <p className="auth-hint">
          Passwords must be at least {MIN_PASSWORD_LENGTH} characters long and
          no more than {MAX_PASSWORD_LENGTH} characters.
        </p>
        <Button
          className="auth-submit"
          disabled={submitting || !isFormValid()}
          size="large"
          type="submit"
          variant="primary"
        >
          {submitting ? "Creating account…" : "Create account"}
        </Button>
        <p className="auth-footer">
          Already have an account?{" "}
          <Button onClick={() => navigate("/login")} variant="quiet">
            Sign in
          </Button>
        </p>
      </FormLayout>
    </main>
  );
}
