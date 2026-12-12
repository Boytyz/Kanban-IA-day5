import { expect, test, type Locator, type Page } from "@playwright/test";

// All tests share one database, so each one uses its own cards and column.

const signIn = async (page: Page, password = "password") => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

/** Run an action that changes the board and wait until the server has saved it. */
const saved = async (page: Page, action: () => Promise<void>) => {
  const save = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/board") && response.request().method() === "PUT"
  );
  await action();
  expect((await save).status()).toBe(204);
};

const addCard = async (page: Page, column: Locator, title: string, details: string) => {
  await column.getByRole("button", { name: /add a card/i }).click();
  await column.getByPlaceholder("Card title").fill(title);
  await column.getByPlaceholder("Details").fill(details);
  await saved(page, () => column.getByRole("button", { name: /add card/i }).click());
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
  test("the board is hidden until signing in", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
  });

  test("the board API refuses requests without a session", async ({ request }) => {
    expect((await request.get("/api/board")).status()).toBe(401);
  });

  test("wrong credentials show an error", async ({ page }) => {
    await signIn(page, "wrong");
    await expect(page.getByText("Invalid username or password.")).toBeVisible();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
  });

  test("signing in shows the board and survives a reload", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

    await page.reload();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  });

  test("logging out returns to the login form", async ({ page }) => {
    await signIn(page);
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });
});

test.describe("board", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  });

  test("an added card is still there after a reload", async ({ page }) => {
    const column = page.getByTestId("column-col-backlog");
    await addCard(page, column, "Playwright card", "Added via e2e.");
    await expect(column.getByText("Playwright card")).toBeVisible();

    await page.reload();
    await expect(
      page.getByTestId("column-col-backlog").getByText("Playwright card")
    ).toBeVisible();
    await expect(page.getByText("Added via e2e.")).toBeVisible();
  });

  test("an edited card is still edited after a reload", async ({ page }) => {
    const column = page.getByTestId("column-col-discovery");
    await addCard(page, column, "Card to edit", "Before");

    await column.getByRole("button", { name: "Edit Card to edit", exact: true }).click();
    await column.getByLabel("Card title").fill("Edited card");
    await column.getByLabel("Card details").fill("After");
    await saved(page, () => column.getByRole("button", { name: "Save" }).click());

    await page.reload();
    await expect(column.getByText("Edited card")).toBeVisible();
    await expect(column.getByText("After", { exact: true })).toBeVisible();
    await expect(page.getByText("Card to edit")).toHaveCount(0);
  });

  test("a removed card stays removed after a reload", async ({ page }) => {
    const column = page.getByTestId("column-col-discovery");
    await addCard(page, column, "Card to remove", "Temporary");

    await saved(page, () =>
      column.getByRole("button", { name: "Delete Card to remove", exact: true }).click()
    );
    await expect(page.getByText("Card to remove")).toHaveCount(0);

    await page.reload();
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
    await expect(page.getByText("Card to remove")).toHaveCount(0);
  });

  test("a card dragged to another column stays there after a reload", async ({ page }) => {
    const card = page.getByTestId("card-card-1");
    const target = page.getByTestId("column-col-review");
    await saved(page, () => dragTo(page, card, target));
    await expect(target.getByTestId("card-card-1")).toBeVisible();

    await page.reload();
    await expect(
      page.getByTestId("column-col-review").getByTestId("card-card-1")
    ).toBeVisible();
    await expect(
      page.getByTestId("column-col-backlog").getByTestId("card-card-1")
    ).toHaveCount(0);
  });

  test("a renamed column keeps its name after a reload", async ({ page }) => {
    const title = page.getByTestId("column-col-done").getByLabel("Column title");
    await title.fill("Shipped");
    // The last save to finish carries the full name; wait for the network to settle.
    await page.waitForLoadState("networkidle");

    await page.reload();
    await expect(
      page.getByTestId("column-col-done").getByLabel("Column title")
    ).toHaveValue("Shipped");
  });

  test("the board is still there after signing out and in again", async ({ page }) => {
    const column = page.getByTestId("column-col-progress");
    await addCard(page, column, "Survives sign out", "Persistent");

    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page);
    await expect(
      page.getByTestId("column-col-progress").getByText("Survives sign out")
    ).toBeVisible();
  });
});

test.describe("AI assistant", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  });

  test("the sidebar opens and closes", async ({ page }) => {
    const sidebar = page.getByRole("complementary", { name: "AI assistant" });
    await expect(sidebar).toBeHidden();
    await page.getByRole("button", { name: "AI assistant" }).click();
    await expect(sidebar).toBeVisible();
    await sidebar.getByRole("button", { name: "Close" }).click();
    await expect(sidebar).toBeHidden();
  });

  test("without an API key the chat explains what is missing", async ({ page }) => {
    test.skip(!!process.env.OPENROUTER_API_KEY, "an API key is set");
    await page.getByRole("button", { name: "AI assistant" }).click();
    await page.getByLabel("Message").fill("Hello");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("OPENROUTER_API_KEY is not set")).toBeVisible();
  });

  test("a board returned by the AI is shown without a reload", async ({ page }) => {
    // The AI call is replaced at the network level: the reply carries the current
    // board with one more card in Review.
    const board = await (await page.request.get("/api/board")).json();
    board.cards["card-ai"] = { id: "card-ai", title: "Card from the AI", details: "Chat" };
    board.columns[3].cardIds.push("card-ai");
    let sentMessages: unknown;
    await page.route("**/api/chat", async (route) => {
      sentMessages = route.request().postDataJSON().messages;
      await route.fulfill({ json: { reply: "I added the card.", board } });
    });

    await page.getByRole("button", { name: "AI assistant" }).click();
    await page.getByLabel("Message").fill("Add a card to Review");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(page.getByTestId("chat-assistant")).toHaveText("I added the card.");
    await expect(
      page.getByTestId("column-col-review").getByText("Card from the AI")
    ).toBeVisible();
    expect(sentMessages).toEqual([{ role: "user", content: "Add a card to Review" }]);
  });
});
