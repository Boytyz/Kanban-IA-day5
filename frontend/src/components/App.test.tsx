import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/components/App";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { sampleDetail, sampleProfile, sampleSummaries } from "@/test/fixtures";

vi.mock("@/lib/api");

const fillCredentials = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
};

describe("App", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.location.hash = "";
    vi.mocked(api.listBoards).mockResolvedValue(sampleSummaries);
    vi.mocked(api.getBoard).mockResolvedValue(sampleDetail);
  });

  it("shows the sign in form when signed out, and no boards", async () => {
    vi.mocked(api.getProfile).mockResolvedValue(null);
    render(<App />);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText("Your boards")).not.toBeInTheDocument();
    expect(api.listBoards).not.toHaveBeenCalled();
  });

  it("shows the boards when already signed in", async () => {
    vi.mocked(api.getProfile).mockResolvedValue(sampleProfile);
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Roadmap" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Gus/ })).toHaveAttribute("href", "#/account");
  });

  it("shows the boards after signing in", async () => {
    vi.mocked(api.getProfile)
      .mockResolvedValueOnce(null)
      .mockResolvedValue(sampleProfile);
    vi.mocked(api.login).mockResolvedValue();
    render(<App />);

    await fillCredentials("user", "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(api.login).toHaveBeenCalledWith("user", "password");
    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeInTheDocument();
  });

  it("shows an error for wrong credentials", async () => {
    vi.mocked(api.getProfile).mockResolvedValue(null);
    vi.mocked(api.login).mockRejectedValue(new ApiError(401, "Invalid"));
    render(<App />);

    await fillCredentials("user", "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password."
    );
    expect(screen.queryByText("Your boards")).not.toBeInTheDocument();
  });

  it("creates an account", async () => {
    vi.mocked(api.getProfile)
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ username: "alice", displayName: "Alice", role: "member" });
    vi.mocked(api.register).mockResolvedValue();
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    await fillCredentials("alice", "secret-password");
    await userEvent.type(screen.getByLabelText("Your name"), "Alice");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.register).toHaveBeenCalledWith("alice", "secret-password", "Alice");
    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeInTheDocument();
    // A member has no access to user administration.
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
  });

  it("says when a username is taken", async () => {
    vi.mocked(api.getProfile).mockResolvedValue(null);
    vi.mocked(api.register).mockRejectedValue(new ApiError(409, "Taken"));
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    await fillCredentials("alice", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already taken/);
  });

  it("returns to the sign in form after logging out", async () => {
    vi.mocked(api.getProfile).mockResolvedValue(sampleProfile);
    vi.mocked(api.logout).mockResolvedValue();
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(api.logout).toHaveBeenCalled();
  });

  it("opens the board named in the address", async () => {
    window.location.hash = "#/boards/7";
    vi.mocked(api.getProfile).mockResolvedValue(sampleProfile);
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Roadmap" })).toBeInTheDocument();
    expect(api.getBoard).toHaveBeenCalledWith(7);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("shows user administration to administrators only", async () => {
    window.location.hash = "#/users";
    vi.mocked(api.listUsers).mockResolvedValue([]);
    vi.mocked(api.getProfile).mockResolvedValue(sampleProfile);
    const { unmount } = render(<App />);
    expect(await screen.findByRole("heading", { name: "Users" })).toBeInTheDocument();
    unmount();

    vi.mocked(api.getProfile).mockResolvedValue({ ...sampleProfile, role: "member" });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Users" })).not.toBeInTheDocument();
  });

  it("shows an error screen when the server is unreachable, and retries", async () => {
    vi.mocked(api.getProfile).mockRejectedValueOnce(new Error("offline"));
    render(<App />);

    const retry = await screen.findByRole("button", { name: /try again/i });
    expect(screen.getByText(/could not reach the server/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();

    vi.mocked(api.getProfile).mockResolvedValueOnce(null);
    await userEvent.click(retry);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});
