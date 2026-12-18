const userService = require("./user.service");

async function getMyProfile(request, response) {
  const profile = await userService.getProfile(request.auth.userId);
  return response.status(200).json({ data: profile });
}

async function updateMyProfile(request, response) {
  const profile = await userService.updateProfile({
    userId: request.auth.userId,
    input: request.validated.body,
  });

  return response.status(200).json({ data: profile });
}

module.exports = {
  getMyProfile,
  updateMyProfile,
};
