const { createHash, randomBytes, randomUUID } = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { connectDatabase, disconnectDatabase } = require("../config/database");
const {
  ActivityEvent,
  AuthSession,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
  User,
} = require("../models");

let replicaSet;
const INTEGRATION_TEST_PASSWORD = "Integration-test-password-123";
const TEST_AUTH_CONFIG = {
  NODE_ENV: "test",
  JWT_SECRET: "integration-test-secret-that-is-never-used-outside-tests",
  JWT_ISSUER: "devtrack-integration-test",
  JWT_AUDIENCE: "devtrack-integration-test-client",
  JWT_ACCESS_TOKEN_TTL: 900,
  FRONTEND_ORIGINS: ["http://localhost:5173"],
};

async function startIntegrationDatabase() {
  require("../app").locals.config = TEST_AUTH_CONFIG;
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });

  await connectDatabase(replicaSet.getUri("devtrack-integration-test"));
  await Promise.all(
    Object.values({
      ActivityEvent,
      AuthSession,
      Issue,
      IssueComment,
      Project,
      ProjectCounter,
      ProjectMember,
      User,
    }).map((model) => model.init()),
  );
}

async function clearIntegrationDatabase() {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
    throw new Error("Integration database must be connected before cleanup.");
  }

  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) =>
      collection.deleteMany({}),
    ),
  );
}

async function seedIntegrationUser(overrides = {}) {
  if (!replicaSet || mongoose.connection.readyState !== 1) {
    throw new Error(
      "Test users can only be seeded into the isolated test database.",
    );
  }

  return User.create({
    email: `test-${randomUUID()}@example.test`,
    name: "Integration Test User",
    passwordHash: await bcrypt.hash(INTEGRATION_TEST_PASSWORD, 4),
    ...overrides,
  });
}

async function authenticateIntegrationUser(user) {
  const csrfToken = randomBytes(32).toString("hex");
  const session = await AuthSession.create({
    userId: user._id,
    expiresAt: new Date(
      Date.now() + TEST_AUTH_CONFIG.JWT_ACCESS_TOKEN_TTL * 1000,
    ),
    csrfTokenHash: createHash("sha256").update(csrfToken).digest("hex"),
  });
  const accessToken = jwt.sign(
    { sid: session._id.toString() },
    TEST_AUTH_CONFIG.JWT_SECRET,
    {
      algorithm: "HS256",
      audience: TEST_AUTH_CONFIG.JWT_AUDIENCE,
      expiresIn: TEST_AUTH_CONFIG.JWT_ACCESS_TOKEN_TTL,
      issuer: TEST_AUTH_CONFIG.JWT_ISSUER,
      subject: user._id.toString(),
    },
  );

  return {
    Cookie: `devtrack.access=${accessToken}; devtrack.csrf=${csrfToken}`,
    "X-CSRF-Token": csrfToken,
  };
}

async function stopIntegrationDatabase() {
  await disconnectDatabase();
  await replicaSet?.stop();
  replicaSet = undefined;
}

module.exports = {
  authenticateIntegrationUser,
  clearIntegrationDatabase,
  INTEGRATION_TEST_PASSWORD,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
  TEST_AUTH_CONFIG,
};
