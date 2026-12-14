import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountPage } from "@/components/AccountPage";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { sampleProfile } from "@/test/fixtures";

vi.mock("@/lib/api");

const renderPage = (onProfileChange = vi.fn(), onDeleted = vi.fn()) =>
  render(
    <AccountPage
      profile={sampleProfile}
      onProfileChange={onProfileChange}
      onDeleted={onDeleted}
    />
  );

describe("AccountPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("changes the display name", async () => {
    vi.mocked(api.updateProfile).mockResolvedValue();
    const onProfileChange = vi.fn();
    renderPage(onProfileChange);

    const name = screen.getByLabelText("Name");
    expect(name).toHaveValue("Gus");
    await userEvent.clear(name);
    await userEvent.type(name, "Gustave");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));

    expect(api.updateProfile).toHaveBeenCalledWith("Gustave");
    expect(await screen.findByRole("status")).toHaveTextContent("Your name was saved.");
    expect(onProfileChange).toHaveBeenCalled();
  });

  it("changes the password", async () => {
    vi.mocked(api.changePassword).mockResolvedValue();
    renderPage();

    await userEvent.type(screen.getByLabelText("Current password"), "password");
    await userEvent.type(screen.getByLabelText("New password"), "a-better-password");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(api.changePassword).toHaveBeenCalledWith("password", "a-better-password");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your password was changed."
    );
    expect(screen.getByLabelText("Current password")).toHaveValue("");
  });

  it("says when the current password is wrong", async () => {
    vi.mocked(api.changePassword).mockRejectedValue(
      new ApiError(400, "The current password is wrong")
    );
    renderPage();

    await userEvent.type(screen.getByLabelText("Current password"), "nope");
    await userEvent.type(screen.getByLabelText("New password"), "a-better-password");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The current password is wrong"
    );
  });

  it("deletes the account only after confirmation", async () => {
    vi.mocked(api.deleteAccount).mockResolvedValue();
    const onDeleted = vi.fn();
    renderPage(vi.fn(), onDeleted);

    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(api.deleteAccount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(api.deleteAccount).toHaveBeenCalled();
    expect(onDeleted).toHaveBeenCalled();
  });

  it("explains why the account cannot be deleted", async () => {
    vi.mocked(api.deleteAccount).mockRejectedValue(
      new ApiError(409, "The last administrator cannot be deleted")
    );
    const onDeleted = vi.fn();
    renderPage(vi.fn(), onDeleted);

    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The last administrator cannot be deleted"
    );
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
