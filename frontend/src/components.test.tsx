import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdvancedFilters, emptyFilters } from "./AdvancedFilters";
import { ThemeToggle } from "./ThemeToggle";
import { StatusPill } from "./ui";

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("Advanced filters", () => {
  it("validates a reversed date range before applying", async () => {
    const apply = vi.fn();
    const user = userEvent.setup();
    render(
      <AdvancedFilters
        values={{
          ...emptyFilters,
          visit_from: "2025-02-08",
          visit_to: "2025-02-01",
        }}
        onApply={apply}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Start date");
    expect(screen.getByLabelText("Last visit through")).toBeInvalid();
    expect(apply).not.toHaveBeenCalled();
  });

  it("applies compound filters and resets them together", async () => {
    const apply = vi.fn();
    const user = userEvent.setup();
    render(
      <AdvancedFilters
        values={{
          ...emptyFilters,
          visit_from: "2025-02-01",
          visit_to: "2025-02-08",
        }}
        onApply={apply}
      />,
    );
    await user.selectOptions(screen.getByLabelText("Blood type"), "A+");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(apply).toHaveBeenLastCalledWith({
      blood_type: "A+",
      clinician: "",
      visit_from: "2025-02-01",
      visit_to: "2025-02-08",
    });
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(apply).toHaveBeenLastCalledWith(emptyFilters);
  });
});

it("announces and remembers the selected theme", async () => {
  const first = render(<ThemeToggle />);
  const toggle = screen.getByRole("button", { name: "Dark mode" });
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  first.unmount();
  render(<ThemeToggle />);
  expect(screen.getByRole("button", { name: "Dark mode" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

it("communicates status in text", () => {
  render(<StatusPill status="follow_up" />);
  expect(screen.getByText("Needs follow-up")).toBeVisible();
});
