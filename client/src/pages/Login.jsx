import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FormLayout } from "../components/auth/FormLayout";
import { TextField } from "../components/ui/TextField";
import { useAuth } from "../contexts/use-auth";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 72;
const MAX_PASSWORD_UTF8_BYTES = 72;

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

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState(null);
  const [passwordError, setPasswordError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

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
    return !emailError && !passwordError;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);

    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (!isFormValid()) {
      return;
    }

    setSubmitting(true);
    try {
      await login({ email, password });
      navigate("/");
    } catch (error) {
      setSubmitting(false);
      if (error.code === "INVALID_CREDENTIALS") {
        setSubmitError("Email or password is incorrect.");
      } else if (error.code === "VALIDATION_ERROR") {
        setSubmitError(
          error.details?.map((detail) => detail.message).join(" ") ||
            "The submitted data is invalid.",
        );
      } else if (
        error.status === 401 ||
        error.code === "AUTHENTICATION_REQUIRED"
      ) {
        setSubmitError("Please sign in to continue.");
      } else {
        setSubmitError("Unable to sign in. Please try again.");
      }
    }
  }

  return (
    <main className="auth-page">
      <FormLayout
        onSubmit={handleSubmit}
        title="Sign in"
        description="Welcome back. Enter your email and password to continue."
      >
        {submitError && (
          <p className="auth-error" role="alert">
            {submitError}
          </p>
        )}
        <TextField
          error={emailError}
          id="login-email"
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
          id="login-password"
          label="Password"
          name="password"
          required
          type="password"
          value={password}
          onChange={handlePasswordChange}
          autoComplete="current-password"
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
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
        <p className="auth-footer">
          Don&apos;t have an account?{" "}
          <Button onClick={() => navigate("/register")} variant="quiet">
            Create an account
          </Button>
        </p>
      </FormLayout>
    </main>
  );
}
