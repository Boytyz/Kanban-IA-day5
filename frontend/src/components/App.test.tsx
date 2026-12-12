import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/components/App";
import * as api from "@/lib/api";
import { sampleBoard } from "@/test/fixtures";

vi.mock("@/lib/api");

const signIn = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("App", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.getBoard).mockResolvedValue(sampleBoard);
    vi.mocked(api.saveBoard).mockResolvedValue();
    vi.mocked(api.logout).mockResolvedValue();
  });

  it("shows the login form when signed out, and not the board", async () => {
    vi.mocked(api.getUsername).mockResolvedValue(null);
    render(<App />);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByTestId(/column-/i)).not.toBeInTheDocument();
    expect(api.getBoard).not.toHaveBeenCalled();
  });

  it("shows the board when already signed in", async () => {
    vi.mocked(api.getUsername).mockResolvedValue("user");
    render(<App />);

    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("shows the board after signing in", async () => {
    vi.mocked(api.getUsername).mockResolvedValue(null);
    vi.mocked(api.login).mockResolvedValue(true);
    render(<App />);

    await signIn("user", "password");

    expect(api.login).toHaveBeenCalledWith("user", "password");
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("shows an error for wrong credentials", async () => {
    vi.mocked(api.getUsername).mockResolvedValue(null);
    vi.mocked(api.login).mockResolvedValue(false);
    render(<App />);

    await signIn("user", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password."
    );
    expect(screen.queryByTestId(/column-/i)).not.toBeInTheDocument();
  });

  it("returns to the login form after logging out", async () => {
    vi.mocked(api.getUsername).mockResolvedValue("user");
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(api.logout).toHaveBeenCalled();
    expect(screen.queryByTestId(/column-/i)).not.toBeInTheDocument();
  });
});
