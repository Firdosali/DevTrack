const { getCurrentUser, login, logout, register } = require("./auth.service");

async function registerUser(request, response) {
  const user = await register({ input: request.validated.body });
  return response.status(201).json({ data: user });
}

async function loginUser(request, response) {
  const user = await login({
    input: request.validated.body,
    request,
    response,
  });
  return response.status(200).json({ data: user });
}

async function logoutUser(request, response) {
  await logout({
    request,
    response,
    sessionId: request.auth.sessionId,
  });
  return response.status(204).end();
}

async function currentUser(request, response) {
  const user = await getCurrentUser(request.auth.userId);
  return response.status(200).json({ data: user });
}

module.exports = {
  currentUser,
  loginUser,
  logoutUser,
  registerUser,
};
