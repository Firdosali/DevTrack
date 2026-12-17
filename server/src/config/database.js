const mongoose = require("mongoose");

const connectionOptions = {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
};

async function connectDatabase(uri) {
  await mongoose.connect(uri, connectionOptions);
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

async function checkDatabaseHealth() {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
    return false;
  }

  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  checkDatabaseHealth,
  connectDatabase,
  disconnectDatabase,
};
