const bcrypt = require("bcrypt");
const { randomBytes, createHash, timingSafeEqual } = require("node:crypto");
const jwt = require("jsonwebtoken");
const AppError = require("../../errors/app-error");
const { AuthSession, User } = require("../../models");

const PASSWORD_HASH_ROUNDS = 12;
const DUMMY_PASSWORD_HASH =
  "$2b$12$xqKKwNf2RwaUJAAEVd386OaLPzYRcxacmQ.rywKW111o95ADwQ0WK";

function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getAuthConfig(request) {
  const config = request.app.locals.config;
  if (
    !config ||
    typeof config.JWT_SECRET !== "string" ||
    !Array.isArray(config.FRONTEND_ORIGINS)
  ) {
    throw new Error("Authentication configuration has not been initialized.");
  }
  return config;
}

const ACCESS_COOKIE_PATH = "/api/v1";
const CSRF_COOKIE_PATH = "/";

function cookieOptions(config, httpOnly, path) {
  return {
    httpOnly,
    secure: config.NODE_ENV === "production",
    sameSite: config.NODE_ENV === "production" ? "none" : "lax",
    path,
    maxAge: config.JWT_ACCESS_TOKEN_TTL * 1000,
  };
}

function clearCookieOptions(config, httpOnly, path) {
  const options = cookieOptions(config, httpOnly, path);
  delete options.maxAge;
  return options;
}

function createCsrfToken() {
  return randomBytes(32).toString("hex");
}

function hashCsrfToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function setSessionCookies(response, config, accessToken, csrfToken) {
  response.cookie(
    "devtrack.access",
    accessToken,
    cookieOptions(config, true, ACCESS_COOKIE_PATH),
  );
  response.cookie(
    "devtrack.csrf",
    csrfToken,
    cookieOptions(config, false, CSRF_COOKIE_PATH),
  );
}

function clearSessionCookies(response, config) {
  response.clearCookie(
    "devtrack.access",
    clearCookieOptions(config, true, ACCESS_COOKIE_PATH),
  );
  response.clearCookie(
    "devtrack.csrf",
    clearCookieOptions(config, false, CSRF_COOKIE_PATH),
  );
}

async function register({ input }) {
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS),
  });

  return publicUser(user);
}

async function login({ request, response, input }) {
  const config = getAuthConfig(request);
  const user = await User.findOne({ email: input.email }).select(
    "+passwordHash",
  );
  const hasPasswordHash =
    typeof user?.passwordHash === "string" && user.passwordHash.length > 0;
  const passwordMatches = await bcrypt.compare(
    input.password,
    hasPasswordHash ? user.passwordHash : DUMMY_PASSWORD_HASH,
  );

  if (
    !user ||
    !hasPasswordHash ||
    !passwordMatches ||
    user.status !== "active"
  ) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Email or password is incorrect.",
    );
  }

  const expiresAt = new Date(Date.now() + config.JWT_ACCESS_TOKEN_TTL * 1000);
  const csrfToken = createCsrfToken();
  const session = await AuthSession.create({
    userId: user._id,
    expiresAt,
    csrfTokenHash: hashCsrfToken(csrfToken),
  });
  const accessToken = jwt.sign(
    { sid: session._id.toString() },
    config.JWT_SECRET,
    {
      algorithm: "HS256",
      audience: config.JWT_AUDIENCE,
      expiresIn: config.JWT_ACCESS_TOKEN_TTL,
      issuer: config.JWT_ISSUER,
      subject: user._id.toString(),
    },
  );

  setSessionCookies(response, config, accessToken, csrfToken);
  return publicUser(user);
}

async function logout({ sessionId, request, response }) {
  const config = getAuthConfig(request);
  await AuthSession.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  clearSessionCookies(response, config);
}

function tokensMatch(left, right) {
  if (
    typeof left !== "string" ||
    typeof right !== "string" ||
    left.length === 0 ||
    right.length === 0
  ) {
    return false;
  }
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function verifyCsrfToken({ request, session }) {
  const cookieToken = request.cookies?.["devtrack.csrf"];
  const headerToken = request.get("X-CSRF-Token");
  const expectedHash = session.csrfTokenHash;

  if (
    !tokensMatch(cookieToken, headerToken) ||
    typeof expectedHash !== "string" ||
    !tokensMatch(hashCsrfToken(cookieToken), expectedHash)
  ) {
    throw new AppError(
      403,
      "CSRF_VALIDATION_FAILED",
      "CSRF validation failed.",
    );
  }
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user || user.status !== "active") {
    throw new AppError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required.",
    );
  }
  return publicUser(user);
}

module.exports = {
  clearSessionCookies,
  getAuthConfig,
  getCurrentUser,
  hashCsrfToken,
  login,
  logout,
  publicUser,
  register,
  setSessionCookies,
  verifyCsrfToken,
};
