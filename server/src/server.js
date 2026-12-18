const { loadEnvironment } = require("./config/environment");
const { connectDatabase, disconnectDatabase } = require("./config/database");

async function startServer() {
  const config = loadEnvironment();
  const app = require("./app");
  app.locals.config = config;

  await connectDatabase(config.MONGODB_URI);

  const server = app.listen(config.PORT, () => {
    console.log(`DevTrack API listening on port ${config.PORT}`);
  });

  const shutdown = () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startServer().catch(() => {
  console.error(
    "DevTrack API startup failed; check the environment configuration and MongoDB availability.",
  );
  process.exitCode = 1;
});
