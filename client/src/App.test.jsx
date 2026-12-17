import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App", () => {
  it("renders the DevTrack foundation", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: "DevTrack" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Project and issue management foundation"),
    ).toBeInTheDocument();
  });
});
