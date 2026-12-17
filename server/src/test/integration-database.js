const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { connectDatabase, disconnectDatabase } = require("../config/database");
const { Project, ProjectMember, User } = require("../models");

let replicaSet;

async function startIntegrationDatabase() {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });

  await connectDatabase(replicaSet.getUri("devtrack-integration-test"));
  await Promise.all(
    Object.values({ Project, ProjectMember, User }).map((model) =>
      model.init(),
    ),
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
    throw new Error("Test users can only be seeded into the isolated test database.");
  }

  return User.create({
    email: `test-${randomUUID()}@example.test`,
    name: "Integration Test User",
    ...overrides,
  });
}

async function stopIntegrationDatabase() {
  await disconnectDatabase();
  await replicaSet?.stop();
  replicaSet = undefined;
}

module.exports = {
  clearIntegrationDatabase,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
};
