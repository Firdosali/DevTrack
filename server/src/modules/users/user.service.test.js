const mongoose = require("mongoose");
const { User } = require("../../models");
const userService = require("./user.service");

describe("user service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws USER_NOT_FOUND when getting a non-existent or inactive user", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const select = vi.fn().mockResolvedValue(null);
    vi.spyOn(User, "findOne").mockReturnValue({ select });

    await expect(userService.getProfile(userId)).rejects.toMatchObject({
      name: "AppError",
      statusCode: 404,
      code: "USER_NOT_FOUND",
    });
  });

  it("only passes allowlisted profile fields to findOneAndUpdate", async () => {
    const userId = new mongoose.Types.ObjectId();
    const updatedDoc = {
      _id: userId,
      email: "user@example.test",
      name: "Allowed Name",
      avatarUrl: "https://example.test/avatar.png",
      status: "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const select = vi.fn().mockResolvedValue(updatedDoc);
    const findOneAndUpdate = vi
      .spyOn(User, "findOneAndUpdate")
      .mockReturnValue({ select });

    const profile = await userService.updateProfile({
      userId: userId.toString(),
      input: {
        name: "Allowed Name",
        avatarUrl: "https://example.test/avatar.png",
        email: "attacker@example.test",
        passwordHash: "forged-hash",
        status: "disabled",
        role: "owner",
      },
    });

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userId.toString(), status: "active" },
      {
        $set: {
          name: "Allowed Name",
          avatarUrl: "https://example.test/avatar.png",
        },
      },
      { returnDocument: "after", runValidators: true },
    );
    expect(profile).toEqual({
      id: userId.toString(),
      email: "user@example.test",
      name: "Allowed Name",
      avatarUrl: "https://example.test/avatar.png",
      status: "active",
      createdAt: updatedDoc.createdAt,
      updatedAt: updatedDoc.updatedAt,
    });
  });

  it("throws USER_NOT_FOUND when updating a missing user", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const select = vi.fn().mockResolvedValue(null);
    vi.spyOn(User, "findOneAndUpdate").mockReturnValue({ select });

    await expect(
      userService.updateProfile({
        userId,
        input: { name: "Updated" },
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 404,
      code: "USER_NOT_FOUND",
    });
  });
});
