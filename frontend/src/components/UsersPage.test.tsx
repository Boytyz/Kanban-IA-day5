import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UsersPage } from "@/components/UsersPage";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { sampleProfile } from "@/test/fixtures";

vi.mock("@/lib/api");

const users: api.UserSummary[] = [
  {
    username: "user",
    displayName: "Gus",
    role: "admin",
    createdAt: "2026-12-01T10:00:00+00:00",
    boardCount: 2,
  },
  {
    username: "alice",
    displayName: "Alice Martin",
    role: "member",
    createdAt: "2026-12-10T10:00:00+00:00",
    boardCount: 1,
  },
];

const renderPage = async () => {
  render(<UsersPage profile={sampleProfile} />);
  await screen.findByText("Alice Martin");
};

describe("UsersPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.listUsers).mockResolvedValue(users);
  });

  it("lists the users", async () => {
    await renderPage();
    expect(screen.getByTestId("user-user")).toHaveTextContent("Gus (you)");
    const alice = screen.getByTestId("user-alice");
    expect(within(alice).getByLabelText("Role of Alice Martin")).toHaveValue("member");
    // An administrator cannot delete their own account from this list.
    expect(
      within(screen.getByTestId("user-user")).queryByRole("button", { name: "Delete" })
    ).not.toBeInTheDocument();
  });

  it("changes a role", async () => {
    vi.mocked(api.updateUser).mockResolvedValue();
    await renderPage();

    await userEvent.selectOptions(
      screen.getByLabelText("Role of Alice Martin"),
      "Administrator"
    );

    expect(api.updateUser).toHaveBeenCalledWith("alice", { role: "admin" });
    await waitFor(() => expect(api.listUsers).toHaveBeenCalledTimes(2));
  });

  it("shows why a change was refused", async () => {
    vi.mocked(api.updateUser).mockRejectedValue(
      new ApiError(409, "The last administrator cannot become a member")
    );
    await renderPage();

    await userEvent.selectOptions(screen.getByLabelText("Role of Gus"), "Member");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The last administrator cannot become a member"
    );
  });

  it("resets a password", async () => {
    vi.mocked(api.updateUser).mockResolvedValue();
    await renderPage();

    await userEvent.click(
      within(screen.getByTestId("user-alice")).getByRole("button", {
        name: "Reset password",
      })
    );
    await userEvent.type(screen.getByLabelText("New password"), "reset-by-admin");
    await userEvent.click(screen.getByRole("button", { name: "Set password" }));

    expect(api.updateUser).toHaveBeenCalledWith("alice", { password: "reset-by-admin" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("deletes a user only after confirmation", async () => {
    vi.mocked(api.deleteUser).mockResolvedValue();
    await renderPage();

    await userEvent.click(
      within(screen.getByTestId("user-alice")).getByRole("button", { name: "Delete" })
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      'The account "alice" and the 1 board it owns will be deleted.'
    );
    expect(api.deleteUser).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete user" }));

    expect(api.deleteUser).toHaveBeenCalledWith("alice");
    await waitFor(() => expect(api.listUsers).toHaveBeenCalledTimes(2));
  });
});
