const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const AppError = require("../errors/app-error");
const { AuthSession, User } = require("../models");
const {
  getAuthConfig,
  verifyCsrfToken,
} = require("../modules/auth/auth.service");

const ACCESS_COOKIE = "devtrack.access";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const OBJECT_ID_PATTERN = /^[\da-f]{24}$/i;

function isValidObjectIdString(value) {
  return (
    typeof value === "string" &&
    OBJECT_ID_PATTERN.test(value) &&
    mongoose.isValidObjectId(value)
  );
}

async function authenticate(request, _response, next) {
  try {
    const config = getAuthConfig(request);
    const token = request.cookies?.[ACCESS_COOKIE];
    if (typeof token !== "string" || token.length === 0) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
      );
    }

    let claims;
    try {
      claims = jwt.verify(token, config.JWT_SECRET, {
        algorithms: ["HS256"],
        audience: config.JWT_AUDIENCE,
        issuer: config.JWT_ISSUER,
      });
    } catch {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
      );
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      !claims ||
      typeof claims !== "object" ||
      Array.isArray(claims) ||
      !isValidObjectIdString(claims.sub) ||
      !isValidObjectIdString(claims.sid) ||
      !Number.isInteger(claims.iat) ||
      !Number.isInteger(claims.exp) ||
      claims.iat > claims.exp ||
      claims.exp <= nowSeconds
    ) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
      );
    }

    const now = new Date();
    const session = await AuthSession.findOne({
      _id: claims.sid,
      userId: claims.sub,
      revokedAt: null,
      expiresAt: { $gt: now },
    }).select("+csrfTokenHash");

    if (
      !session ||
      !(await User.exists({ _id: claims.sub, status: "active" }))
    ) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
      );
    }

    if (MUTATING_METHODS.has(request.method)) {
      verifyCsrfToken({ request, session });
    }

    const sessionUpdate = await AuthSession.updateOne(
      {
        _id: claims.sid,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { lastUsedAt: new Date() } },
    );

    if (sessionUpdate?.matchedCount !== 1) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
      );
    }

    request.auth = {
      userId: claims.sub,
      sessionId: claims.sid,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = authenticate;
