import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminCollection } from "./admin-collection";

const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

describe("AdminCollection", () => {
  it("exposes a labelled, keyboard-reachable announcement draft form", () => {
    render(
      <AdminCollection
        description="Manage persisted announcements."
        records={[]}
        resource="announcements"
        title="Announcements"
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Announcements" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Slug")).toBeRequired();
    expect(screen.getByLabelText("Title")).toBeRequired();
    expect(screen.getByLabelText("Excerpt")).toBeRequired();
    expect(screen.getByLabelText("Category")).toBeInTheDocument();
    expect(screen.getByText("Content")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Heading" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bullets" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Create draft" })).toBeEnabled();
  });

  it("hides lifecycle controls for terminal archived records", () => {
    render(
      <AdminCollection
        description="Manage persisted announcements."
        records={[
          {
            id: "announcement-1",
            slug: "archived-notice",
            title: "Archived notice",
            status: "ARCHIVED",
          },
        ]}
        resource="announcements"
        title="Announcements"
      />,
    );

    expect(screen.getByText("ARCHIVED")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
  });

  it("allows support status changes without forcing an internal note", () => {
    render(
      <AdminCollection
        description="Manage support."
        records={[
          {
            id: "ticket-1",
            reference: "AVL-202607-TEST1234",
            status: "OPEN",
          },
        ]}
        resource="support"
        title="Support"
      />,
    );

    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByLabelText("Internal note")).not.toBeRequired();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
