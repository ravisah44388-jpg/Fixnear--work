import { test, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "./App";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] }));
});

test("renders the marketplace with an empty result state", async () => {
  render(<App />);
  expect(await screen.findByText("No services found")).toBeInTheDocument();
  expect(screen.getByText("Available services")).toBeInTheDocument();
});

test("switching theme updates the document and is remembered", async () => {
  render(<App />);
  fireEvent.click(screen.getByLabelText("Change theme"));
  fireEvent.click(screen.getByRole("option", { name: /Midnight/ }));
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe("midnight"));
  expect(localStorage.getItem("fixnear_theme")).toBe("midnight");
});
