import { expect, test } from "@playwright/test";
import type { PatientPage } from "../src/api";

const listEndpoint = /\/api\/patients(?:\?.*)?$/;
const counts = { active: 2, follow_up: 0, inactive: 0 };

function pageOf(name?: string): PatientPage {
  return {
    items: name
      ? [
          {
            id: 1,
            first_name: name,
            middle_name: null,
            postal_address: null,
            last_name: "Fixture",
            date_of_birth: "1980-01-01",
            age: 46,
            email: "fixture@example.com",
            phone: "415-555-0188",
            address: "Example City",
            last_visit: null,
            preferred_name: null,
            primary_care_clinician: null,
            next_appointment: null,
            blood_type: "Unknown",
            status: "active",
            allergies: [],
            conditions: [],
          },
        ]
      : [],
    total: name ? 1 : 0,
    page: 1,
    page_size: 8,
    counts,
  };
}

test("search remains usable while loading and displays only the latest result", async ({
  page,
}) => {
  let releaseSlowSearch = () => {};
  const slowSearch = new Promise<void>((resolve) => {
    releaseSlowSearch = resolve;
  });
  let slowSearchFinished = Promise.resolve();
  await page.route(listEndpoint, async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "slow") {
      slowSearchFinished = slowSearch.then(() =>
        route.fulfill({ json: pageOf("Old") }),
      );
      await slowSearchFinished;
    } else {
      await route.fulfill({
        json: pageOf(query === "latest" ? "Latest" : "Initial"),
      });
    }
  });

  await page.goto("/patients");
  const search = page.getByRole("searchbox", { name: "Search patients" });
  await expect(
    page.getByRole("link", { name: /Initial Fixture/ }),
  ).toBeVisible();
  const dispatched = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("q") === "slow",
  );
  try {
    await search.fill("slow");
    await dispatched;
    await expect(search).toBeEnabled();
    await search.fill("latest");
    await expect(
      page.getByRole("link", { name: /Latest Fixture/ }),
    ).toBeVisible();
  } finally {
    releaseSlowSearch();
    await slowSearchFinished;
  }
  await expect(search).toHaveValue("latest");
  await expect(
    page.getByRole("link", { name: /Latest Fixture/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Old Fixture/ })).toHaveCount(0);
});

test("the directory recovers from a network failure and an empty search", async ({
  page,
}) => {
  let available = false;
  await page.route(listEndpoint, async (route) => {
    if (!available) return route.abort("failed");
    const query = new URL(route.request().url()).searchParams.get("q");
    await route.fulfill({ json: pageOf(query ? undefined : "Recovered") });
  });
  await page.goto("/patients");
  await expect(page.getByRole("alert")).toContainText(
    "Couldn’t reach the registry",
  );
  available = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("link", { name: /Recovered Fixture/ }),
  ).toBeVisible();

  await page
    .getByRole("searchbox", { name: "Search patients" })
    .fill("no match");
  await expect(
    page.getByRole("heading", { name: "No patients found" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(
    page.getByRole("link", { name: /Recovered Fixture/ }),
  ).toBeVisible();
});

test("the form blocks invalid input and preserves values after server and network errors", async ({
  page,
}) => {
  let submissions = 0;
  await page.route(listEndpoint, async (route) => {
    submissions += 1;
    if (submissions === 1) {
      return route.fulfill({
        status: 422,
        json: {
          detail: [
            {
              loc: ["body", "email"],
              msg: "Enter an email address with a valid domain.",
            },
          ],
        },
      });
    }
    await route.abort("failed");
  });

  await page.goto("/patients/new");
  const save = page.getByRole("button", { name: "Save patient" });
  const firstName = page.getByRole("textbox", { name: "First name" });
  await save.click();
  await expect(firstName).toBeFocused();
  expect(submissions).toBe(0);

  await firstName.fill("Synthetic");
  await page.getByRole("textbox", { name: "Last name" }).fill("Patient");
  await page.getByLabel("Date of birth").fill("1980-01-01");
  const email = page.getByRole("textbox", { name: "Email" });
  await email.fill("synthetic@example.com");
  await page.getByRole("textbox", { name: "Phone" }).fill("415-555-0188");
  await page
    .getByRole("textbox", { name: "Address line 1" })
    .fill("Example City");
  await save.click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByText("Enter an email address with a valid domain."),
  ).toBeVisible();

  await email.fill("other@example.com");
  await save.click();
  await expect(page.getByRole("alert")).toContainText(
    "Couldn’t reach the registry",
  );
  await expect(email).toHaveValue("other@example.com");
  await expect(firstName).toHaveValue("Synthetic");
  await expect(save).toBeEnabled();
});

test("the real Compose frontend handles deep links and 375px keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/patients/1");
  await expect(
    page.getByRole("heading", { name: "Chart summary" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Patient directory" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Patient directory" }),
  ).toBeVisible();
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(375);

  await page.goto("/patients/9223372036854775807");
  await expect(
    page.getByRole("heading", { name: "Patient record not found" }),
  ).toBeVisible();
  await page.goto("/missing-page");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});

test("virtual rows stay bounded and the last record is reachable by keyboard", async ({
  page,
}) => {
  const fixtures = Array.from({ length: 75 }, (_, index) => ({
    ...pageOf("Virtual").items[0],
    id: index + 1,
    last_name: "Record " + String(index + 1).padStart(2, "0"),
  }));
  await page.route(listEndpoint, async (route) => {
    const size = Number(
      new URL(route.request().url()).searchParams.get("page_size"),
    );
    await route.fulfill({
      json: {
        items: fixtures.slice(0, size),
        page: 1,
        page_size: size,
        total: fixtures.length,
        counts: { active: fixtures.length, follow_up: 0, inactive: 0 },
      },
    });
  });

  await page.goto("/patients");
  await page
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("100");
  const viewport = page.getByRole("region", {
    name: "Scrollable patient results",
  });
  const first = viewport.getByRole("link", { name: /Virtual Record 01/ });
  await expect(first).toBeVisible();
  expect(await viewport.locator("tbody tr[data-index]").count()).toBeLessThan(
    30,
  );
  await first.focus();
  for (let index = 0; index < 24; index++) await page.keyboard.press("Tab");
  await expect(
    viewport.getByRole("link", { name: /Virtual Record 25/ }),
  ).toBeFocused();
  await viewport.focus();
  await viewport.press("End");
  const last = viewport.getByRole("link", { name: /Virtual Record 75/ });
  await expect(last).toBeInViewport();
  await last.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(
    viewport.getByRole("link", { name: /Virtual Record 74/ }),
  ).toBeFocused();
  expect(await viewport.locator("tbody tr[data-index]").count()).toBeLessThan(
    30,
  );
});

test("advanced search links carry combined filters and dark mode persists", async ({
  page,
}) => {
  await page.goto("/patients");
  const advanced = page.getByText("Filters", { exact: true });
  await advanced.click();
  await page.getByLabel("Blood type").selectOption("O+");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/blood_type=O%2B/);
  await page
    .getByRole("searchbox", { name: "Search patients" })
    .fill("PT-0001");
  await expect(
    page.getByRole("link", { name: /Amelia Bennett/ }),
  ).toBeVisible();
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible();
  await expect(page).toHaveURL(/blood_type=O%2B/);

  const toggle = page.getByRole("button", { name: "Dark mode" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Blood type")).toHaveValue("O+");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("schedule worklist shows a patient entered in the chart form", async ({
  page,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const preferredName = "Schedule <b>Reviewer</b>";
  const displayedName = `Synthetic "${preferredName}" Example Reviewer`;
  await page.goto("/patients/new");
  await page.getByRole("textbox", { name: "First name" }).fill("Synthetic");
  await page.getByRole("textbox", { name: "Last name" }).fill("Reviewer");
  await page.getByLabel("Middle name (optional)").fill("Example");
  await page.getByLabel("Preferred name (optional)").fill(preferredName);
  await page.getByLabel("Date of birth").fill("1980-01-01");
  await page
    .getByRole("textbox", { name: "Email" })
    .fill(`schedule-${Date.now()}@example.com`);
  await page.getByRole("textbox", { name: "Phone" }).fill("415-555-0188");
  await page.getByRole("textbox", { name: "Address line 1" }).fill("Juniper");
  await page
    .getByRole("button", { name: "120 Juniper Way, Example City" })
    .click();
  await expect(page.getByLabel("City (optional)")).toHaveValue("Example City");
  await expect(page.getByLabel("Postal code (optional)")).toHaveValue("90000");
  await page.getByLabel("Address line 2 (optional)").fill("Unit 4");
  await page.getByLabel("Next appointment (optional)").fill(today);
  await page.getByLabel("Primary care clinician (optional)").fill("Dr. Ellis");
  await page.getByRole("button", { name: "Save patient" }).click();
  await expect(page).toHaveURL(/\/patients\/\d+$/);
  const chartId = new URL(page.url()).pathname.split("/").at(-1);
  try {
    const heading = page.getByRole("heading", {
      name: displayedName,
      exact: true,
    });
    await expect(heading).toBeVisible();
    await expect(heading.locator("b")).toHaveCount(0);
    await expect(page.getByText("Dr. Ellis", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Synthetic Example Reviewer", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "120 Juniper Way, Unit 4, Example City, CA 90000, United States",
        { exact: true },
      ),
    ).toBeVisible();
    await page.getByRole("link", { name: "Edit patient" }).click();
    await expect(page.getByLabel("Middle name (optional)")).toHaveValue(
      "Example",
    );
    await expect(page.getByLabel("Address line 2 (optional)")).toHaveValue(
      "Unit 4",
    );
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    const upcoming = page.getByRole("region", {
      name: "Upcoming appointments",
    });
    await expect(
      upcoming.getByRole("link").filter({ hasText: displayedName }),
    ).toBeVisible();
    await upcoming.getByRole("link", { name: "Open worklist" }).click();
    await expect(
      page.getByRole("combobox", { name: "Sort patients" }),
    ).toHaveValue("appointment");
  } finally {
    const removed = await page.request.delete(`/api/patients/${chartId}`);
    expect(removed.status()).toBe(204);
  }
});

test("procedure details are optional and retain the older recovery evidence", async ({
  page,
}) => {
  await page.goto("/patients/1");
  const section = page.getByRole("region", { name: "Clinical notes" });
  await expect(section.getByLabel("New chart note")).toBeVisible();
  await expect(section.getByLabel("Procedure name")).toHaveCount(0);
  await section
    .getByRole("checkbox", { name: "Add a procedure (optional)" })
    .check();
  await expect(section.getByLabel("Procedure name")).toBeVisible();
  await expect(section.getByLabel("Procedure date")).toBeVisible();
  const estimate = section.getByLabel("Estimated recovery (optional)");
  await expect(estimate).toHaveValue("");
  await estimate.selectOption("42");
  await expect(estimate).toHaveValue("42");
  const summary = page.getByRole("region", { name: "Chart summary" });
  const evidence = summary.getByRole("link", {
    name: "Read recovery note for Left knee arthroscopy",
  });
  await evidence.click();
  await expect(page.locator(":target")).toContainText("Left knee arthroscopy");
  await expect(section.locator("ol li").last()).toContainText("Note #1");
});

test("Bobby is visible on the overview and the default first directory page", async ({
  page,
}) => {
  await page.goto("/");
  const upcoming = page.getByRole("region", { name: "Upcoming appointments" });
  await expect(
    upcoming.getByRole("link", { name: /"Bobby Tables O'Neil"/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open patient directory" }).click();
  await expect(
    page.getByRole("combobox", { name: "Sort patients" }),
  ).toHaveValue("appointment");
  const rows = page
    .getByRole("region", { name: "Patient records" })
    .locator("tbody tr");
  await expect(rows).toHaveCount(8);
  const bobby = rows.getByRole("link", { name: /"Bobby Tables O'Neil"/ });
  await expect(bobby).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 375);
  await bobby.click();
  await expect(
    page.getByRole("heading", {
      name: /.+ "Bobby Tables O'Neil" .+/,
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 375);
});

test("overview counts render and clinician filters combine with both age sorts", async ({
  page,
}) => {
  await page.goto("/");
  const metrics = page.locator(".overview-metrics");
  await expect(metrics).toContainText(/Scheduled today\s*\d+/);
  await expect(metrics).toContainText(/Scheduled this week\s*\d+/);
  await expect(metrics).toContainText(/Seen this month\s*\d+/);
  await page.getByRole("link", { name: "Open patient directory" }).click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Primary care clinician").selectOption("Dr. Hana Park");
  const heights = await page
    .locator(".advanced-filters :is(input, select)")
    .evaluateAll((fields) =>
      fields.map((field) => field.getBoundingClientRect().height),
    );
  expect(new Set(heights).size).toBe(1);
  await page.getByRole("button", { name: "Apply filters" }).click();
  const sort = page.getByRole("combobox", { name: "Sort patients" });
  const records = page.getByRole("region", { name: "Patient records" });
  const displayedAges = async () =>
    (await records.locator("tbody td.age").allTextContents()).map((text) =>
      Number(text.match(/\d+/)?.[0]),
    );

  async function sortByAge(order: "age" | "age_asc") {
    // A settled previous page can still be visible while the new query starts.
    const response = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/api/patients" &&
        url.searchParams.get("sort") === order &&
        url.searchParams.get("clinician") === "Dr. Hana Park" &&
        response.ok()
      );
    });
    await sort.selectOption(order);
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("sort") === order,
    );
    const pageData = (await (await response).json()) as PatientPage;
    const ages = pageData.items.map((patient) => patient.age);
    await expect.poll(displayedAges).toEqual(ages);
    return ages;
  }

  const oldest = await sortByAge("age");
  expect(oldest.length).toBeGreaterThan(1);
  expect(oldest).toEqual([...oldest].sort((a, b) => b - a));
  expect(await sortByAge("age_asc")).toEqual([...oldest].reverse());
});
