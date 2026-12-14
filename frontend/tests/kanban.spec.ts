import { expect, test, type Locator, type Page } from "@playwright/test";

// All tests share one database. Tests that change a board create their own.

const signIn = async (page: Page, username = "user", password = "password") => {
  await page.goto("/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

const boardsHeading = (page: Page) => page.getByRole("heading", { name: "Your boards" });

/** Create a board through the API and open it. Returns its id. */
const openNewBoard = async (page: Page, name: string, template = "basic") => {
  const response = await page.request.post("/api/boards", { data: { name, template } });
  const { id } = await response.json();
  await page.goto(`/#/boards/${id}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return id as number;
};

/** Run an action that changes the board and wait until the server has saved it. */
const saved = async (page: Page, action: () => Promise<void>) => {
  const save = page.waitForResponse(
    (response) =>
      /\/api\/boards\/\d+$/.test(response.url()) && response.request().method() === "PUT"
  );
  await action();
  expect((await save).status()).toBe(200);
};

const column = (page: Page, title: string) =>
  page.getByRole("region", { name: title, exact: true });

const addCard = async (page: Page, target: Locator, title: string, details = "") => {
  await target.getByRole("button", { name: /add a card/i }).click();
  await target.getByPlaceholder("Card title").fill(title);
  await target.getByPlaceholder(/Details/).fill(details);
  await saved(page, () => target.getByRole("button", { name: /add card/i }).click());
};

const dragTo = async (page: Page, card: Locator, target: Locator) => {
  const cardBox = (await card.boundingBox())!;
  const targetBox = (await target.boundingBox())!;
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + 20);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 120, {
    steps: 12,
  });
  await page.mouse.up();
};

test.describe("sign in", () => {
  test("nothing is shown until signing in", async ({ page }) => {
    await page.goto("/#/boards/1");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
  });

  test("the API refuses requests without a session", async ({ request }) => {
    expect((await request.get("/api/boards")).status()).toBe(401);
    expect((await request.get("/api/boards/1")).status()).toBe(401);
  });

  test("wrong credentials show an error", async ({ page }) => {
    await signIn(page, "user", "wrong");
    await expect(page.getByText("Invalid username or password.")).toBeVisible();
    await expect(boardsHeading(page)).toHaveCount(0);
  });

  test("signing in shows the boards and survives a reload", async ({ page }) => {
    await signIn(page);
    await expect(boardsHeading(page)).toBeVisible();
    await expect(page.getByRole("link", { name: "Welcome board" })).toBeVisible();

    await page.reload();
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("logging out returns to the sign in form", async ({ page }) => {
    await signIn(page);
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });
});

test.describe("accounts", () => {
  test("a new person creates an account and gets a guided tour", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByLabel("Username").fill("marie");
    await page.getByLabel("Your name").fill("Marie Curie");
    await page.getByLabel("Password").fill("radium-1898");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(boardsHeading(page)).toBeVisible();
    await expect(page.getByRole("link", { name: /Marie Curie/ })).toBeVisible();
    // Members do not see user administration.
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);

    await page.getByRole("link", { name: "Welcome board" }).click();
    await expect(page.getByText("Start here: move this card")).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page, "marie", "radium-1898");
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("a taken username is refused", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByLabel("Username").fill("user");
    await page.getByLabel("Password").fill("another-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/already taken/)).toBeVisible();
  });

  test("changing the display name and the password", async ({ page }) => {
    await page.request.post("/api/register", {
      data: { username: "pierre", password: "first-password" },
    });
    await page.goto("/#/account");
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill("Pierre C.");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByText("Your name was saved.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Pierre C\./ })).toBeVisible();

    await page.getByLabel("Current password").fill("first-password");
    await page.getByLabel("New password").fill("second-password");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText(/Your password was changed/)).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page, "pierre", "first-password");
    await expect(page.getByText("Invalid username or password.")).toBeVisible();
    await signIn(page, "pierre", "second-password");
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("an administrator manages users", async ({ page, browser }) => {
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    await other.request.post("/api/register", {
      data: { username: "temp", password: "temp-password", displayName: "Temp Person" },
    });

    await signIn(page);
    await page.getByRole("link", { name: "Users" }).click();
    const row = page.getByTestId("user-temp");
    await expect(row).toContainText("Temp Person");

    await row.getByLabel("Role of Temp Person").selectOption("admin");
    await expect(row.getByLabel("Role of Temp Person")).toHaveValue("admin");
    expect((await other.request.get("/api/users")).status()).toBe(200);

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete user" }).click();
    await expect(page.getByTestId("user-temp")).toHaveCount(0);
    expect((await other.request.get("/api/me")).status()).toBe(401);
    await other.close();
  });
});

test.describe("boards", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("creating, renaming, duplicating and deleting a board", async ({ page }) => {
    await page.getByRole("button", { name: "New board" }).click();
    await page.getByLabel("Board name").fill("Summer trip");
    await page.getByLabel(/Description/).fill("Two weeks in Brittany");
    // Templates are cards to click; the radio inside is visually hidden.
    await page.getByText("From first idea to delivery, with a review step.").click();
    await expect(page.getByRole("radio", { name: /Project/ })).toBeChecked();
    await page.getByRole("button", { name: "Create board" }).click();

    // The new board opens, with the template's columns.
    await expect(page.getByRole("heading", { name: "Summer trip" })).toBeVisible();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
    await expect(page.getByText("Two weeks in Brittany")).toBeVisible();

    await page.getByRole("link", { name: "All boards" }).click();
    await page.getByRole("button", { name: "Actions for Summer trip" }).click();
    await page.getByRole("menuitem", { name: "Rename or describe" }).click();
    await page.getByLabel("Board name").fill("Brittany");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("link", { name: "Brittany", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Actions for Brittany" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(page.getByRole("link", { name: "Brittany (copy)" })).toBeVisible();

    for (const name of ["Brittany (copy)", "Brittany"]) {
      await page.getByRole("button", { name: `Actions for ${name}`, exact: true }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Delete board" }).click();
      await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
    }
    await page.reload();
    await expect(page.getByRole("link", { name: "Welcome board" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Brittany/ })).toHaveCount(0);
  });

  test("a board that does not exist is explained", async ({ page }) => {
    await page.goto("/#/boards/99999");
    await expect(page.getByRole("heading", { name: "Board not found" })).toBeVisible();
    await page.getByRole("button", { name: "Back to your boards" }).click();
    await expect(boardsHeading(page)).toBeVisible();
  });
});

test.describe("board", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("an added card is still there after a reload", async ({ page }) => {
    await openNewBoard(page, "Add card");
    await addCard(page, column(page, "To do"), "Playwright card", "Added via e2e.");
    await expect(column(page, "To do").getByText("Playwright card")).toBeVisible();

    await page.reload();
    await expect(column(page, "To do").getByText("Playwright card")).toBeVisible();
    await expect(page.getByText("Added via e2e.")).toBeVisible();
  });

  test("a card's details are edited in its dialog and kept", async ({ page }) => {
    await openNewBoard(page, "Edit card");
    await addCard(page, column(page, "To do"), "Card to edit", "Before");

    await page.getByText("Card to edit").click();
    const dialog = page.getByRole("dialog", { name: "Edit card" });
    await dialog.getByLabel("Card title").fill("Edited card");
    await dialog.getByLabel("Card details").fill("After");
    await dialog.getByLabel("Column").selectOption({ label: "In progress" });
    await dialog.getByLabel("Priority").selectOption("urgent");
    await dialog.getByLabel("Due date").fill("2020-02-29");
    await dialog.getByLabel("Person in charge").selectOption("user");
    await dialog.getByLabel("Labels").fill("travel, budget");
    await dialog.getByLabel("New checklist step").fill("Book the train");
    await dialog.getByLabel("New checklist step").press("Enter");
    await dialog.getByLabel("New checklist step").fill("Pack");
    await dialog.getByRole("button", { name: "Add" }).click();
    await dialog.getByRole("checkbox", { name: "Book the train" }).check();
    await saved(page, () => dialog.getByRole("button", { name: "Save" }).click());

    await page.reload();
    const moved = column(page, "In progress");
    await expect(moved.getByText("Edited card")).toBeVisible();
    await expect(moved.getByText("After", { exact: true })).toBeVisible();
    await expect(moved.getByText("Urgent")).toBeVisible();
    await expect(moved.getByText(/Overdue:/)).toBeVisible();
    await expect(moved.getByText("travel")).toBeVisible();
    await expect(moved.getByText("1/2")).toBeVisible();
    await expect(page.getByText("Card to edit")).toHaveCount(0);

    // The filters narrow what is shown.
    await addCard(page, column(page, "To do"), "Another card");
    await page.getByLabel("Search cards").fill("budget");
    await expect(page.locator('[data-testid^="card-"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.locator('[data-testid^="card-"]')).toHaveCount(2);
  });

  test("a removed card stays removed, unless the removal is undone", async ({ page }) => {
    await openNewBoard(page, "Remove card");
    const todo = column(page, "To do");
    await addCard(page, todo, "Card to remove");
    await addCard(page, todo, "Card to restore");

    await saved(page, () =>
      todo.getByRole("button", { name: "Delete Card to remove", exact: true }).click()
    );
    await saved(page, () =>
      todo.getByRole("button", { name: "Delete Card to restore", exact: true }).click()
    );
    await saved(page, () => page.getByRole("button", { name: "Undo" }).click());

    await page.reload();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(3);
    await expect(page.getByText("Card to remove")).toHaveCount(0);
    await expect(column(page, "To do").getByText("Card to restore")).toBeVisible();
  });

  test("a card dragged to another column stays there after a reload", async ({ page }) => {
    await openNewBoard(page, "Drag card");
    await addCard(page, column(page, "To do"), "Card to drag");

    const target = column(page, "Done");
    const card = page.locator('[data-testid^="card-"]');
    await saved(page, () => dragTo(page, card, target));
    await expect(target.getByText("Card to drag")).toBeVisible();

    await page.reload();
    await expect(column(page, "Done").getByText("Card to drag")).toBeVisible();
    await expect(column(page, "To do").getByText("Card to drag")).toHaveCount(0);
    await expect(page.getByText("100% of the cards are done")).toBeVisible();
  });

  test("columns are renamed, added, moved and deleted", async ({ page }) => {
    await openNewBoard(page, "Columns");
    const title = column(page, "Done").getByLabel("Column title");
    await saved(page, async () => {
      await title.fill("Shipped");
      // The rename is committed on blur, so move focus away.
      await title.blur();
    });

    await page.getByRole("button", { name: "Add column" }).click();
    await page.getByLabel("New column title").fill("Blocked");
    await saved(page, () => page.getByLabel("New column title").press("Enter"));

    await page.getByRole("button", { name: "Column options for Blocked" }).click();
    await saved(page, () => page.getByRole("menuitem", { name: "Move left" }).click());

    await page.getByRole("button", { name: "Column options for To do" }).click();
    await saved(page, () => page.getByRole("menuitem", { name: "Delete column" }).click());

    await page.reload();
    await expect(page.getByLabel("Column title")).toHaveCount(3);
    const titles = await page
      .getByLabel("Column title")
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
    expect(titles).toEqual(["In progress", "Blocked", "Shipped"]);
  });

  test("the board is still there after signing out and in again", async ({ page }) => {
    const id = await openNewBoard(page, "Sign out");
    await addCard(page, column(page, "In progress"), "Survives sign out");

    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page);
    await page.goto(`/#/boards/${id}`);
    await expect(column(page, "In progress").getByText("Survives sign out")).toBeVisible();
  });

  test("a shared board is read-only for a viewer and the changes are logged", async ({
    page,
    browser,
  }) => {
    const id = await openNewBoard(page, "Shared board");
    await addCard(page, column(page, "To do"), "Visible to the team");

    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    await context.request.post("/api/register", {
      data: { username: "viewer1", password: "viewer-password", displayName: "Vera" },
    });

    await page.getByRole("button", { name: /^Share/ }).click();
    const share = page.getByRole("dialog", { name: "Share this board" });
    await share.getByLabel("Username to invite").fill("viewer1");
    await share.getByLabel("Role of the invited person").selectOption("viewer");
    await share.getByRole("button", { name: "Invite" }).click();
    await expect(share.getByText("Vera")).toBeVisible();
    await share.getByRole("button", { name: "Done" }).click();

    await page.getByRole("button", { name: "Activity" }).click();
    const activity = page.getByRole("dialog", { name: "Activity" });
    await expect(activity.getByText('Added "Visible to the team" to "To do"')).toBeVisible();
    await expect(activity.getByText("Shared the board with viewer1 as viewer")).toBeVisible();

    const viewer = await context.newPage();
    await viewer.goto("/");
    await expect(viewer.getByText(/Shared by user - you can view/)).toBeVisible();
    await viewer.goto(`/#/boards/${id}`);
    await expect(viewer.getByText("Visible to the team")).toBeVisible();
    await expect(viewer.getByText("You can view this board but not change it.")).toBeVisible();
    await expect(viewer.getByRole("button", { name: /add a card/i })).toHaveCount(0);
    await context.close();
  });
});

test.describe("AI assistant", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(boardsHeading(page)).toBeVisible();
  });

  test("the sidebar opens and closes", async ({ page }) => {
    await openNewBoard(page, "Assistant");
    const sidebar = page.getByRole("complementary", { name: "AI assistant" });
    await expect(sidebar).toBeHidden();
    await page.getByRole("button", { name: "AI assistant" }).click();
    await expect(sidebar).toBeVisible();
    await sidebar.getByRole("button", { name: "Close" }).click();
    await expect(sidebar).toBeHidden();
  });

  test("without an API key the chat explains what is missing", async ({ page }) => {
    test.skip(!!process.env.OPENROUTER_API_KEY, "an API key is set");
    await openNewBoard(page, "No key");
    await page.getByRole("button", { name: "AI assistant" }).click();
    await page.getByLabel("Message").fill("Hello");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("OPENROUTER_API_KEY is not set")).toBeVisible();
  });

  test("a board returned by the AI is shown without a reload", async ({ page }) => {
    // The AI call is replaced at the network level: the reply carries the current
    // board with one more card in the second column.
    const id = await openNewBoard(page, "AI board");
    const detail = await (await page.request.get(`/api/boards/${id}`)).json();
    const board = detail.board;
    board.cards["card-ai"] = {
      id: "card-ai",
      title: "Card from the AI",
      details: "Chat",
      priority: "high",
      dueDate: null,
      labels: [],
      assignee: null,
      checklist: [],
    };
    board.columns[1].cardIds.push("card-ai");
    let sentMessages: unknown;
    await page.route("**/api/boards/*/chat", async (route) => {
      sentMessages = route.request().postDataJSON().messages;
      await route.fulfill({
        json: { reply: "I added the card.", board, version: detail.version },
      });
    });

    await page.getByRole("button", { name: "AI assistant" }).click();
    await page.getByLabel("Message").fill("Add a card to In progress");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(page.getByTestId("chat-assistant")).toHaveText("I added the card.");
    await expect(column(page, "In progress").getByText("Card from the AI")).toBeVisible();
    expect(sentMessages).toEqual([{ role: "user", content: "Add a card to In progress" }]);
  });
});
