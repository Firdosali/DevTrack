import { afterEach, describe, expect, it, vi } from "vitest";
import { listProjects } from "./projects";
import { createComment, listActivity } from "./issues";

function jsonResponse(payload) {
  return {
    headers: new Headers(),
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
  };
}

describe("API resource wrappers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("preserves project pagination query values and response envelopes", async () => {
    const result = {
      data: [{ id: "project-1" }],
      pagination: { limit: 10, page: 2, total: 11, totalPages: 2 },
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(result));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listProjects({ limit: 10, page: 2, sortBy: "name", sortOrder: "asc" }),
    ).resolves.toEqual(result);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:3001/api/v1/projects?limit=10&page=2&sortBy=name&sortOrder=asc",
    );
  });

  it("uses nested issue comment and activity API paths", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ data: { id: "comment-1" } }));
    vi.stubGlobal("fetch", fetchMock);

    await createComment("project/1", "issue 2", { body: "A useful update" });
    await listActivity("project-1", "issue-2", { limit: 5, page: 1 });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:3001/api/v1/projects/project%2F1/issues/issue%202/comments",
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      credentials: "include",
      method: "POST",
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:3001/api/v1/projects/project-1/issues/issue-2/activity?limit=5&page=1",
    );
  });
});
