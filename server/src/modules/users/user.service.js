const AppError = require("../../errors/app-error");
const { User } = require("../../models");
const { publicUser } = require("../auth/auth.service");

const USER_PROFILE_FIELDS = "email name avatarUrl status createdAt updatedAt";

async function getProfile(userId) {
  const user = await User.findOne({ _id: userId, status: "active" }).select(
    USER_PROFILE_FIELDS,
  );

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  }

  return publicUser(user);
}

async function updateProfile({ userId, input }) {
  const updates = {};

  if (Object.hasOwn(input, "name")) {
    updates.name = input.name;
  }

  if (Object.hasOwn(input, "avatarUrl")) {
    updates.avatarUrl = input.avatarUrl;
  }

  const user = await User.findOneAndUpdate(
    { _id: userId, status: "active" },
    { $set: updates },
    { returnDocument: "after", runValidators: true },
  ).select(USER_PROFILE_FIELDS);

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  }

  return publicUser(user);
}

module.exports = {
  getProfile,
  updateProfile,
};
