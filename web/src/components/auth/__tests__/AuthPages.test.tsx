import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "@/app/login/page";
import DashboardPage from "@/app/dashboard/page";
import { AuthApiError } from "@/lib/auth/api";
import { authNavigation } from "@/lib/auth/navigation";
import type { AuthUser } from "@/lib/auth/types";

const replaceMock = vi.fn();
const mockAuthState = {
  user: null as AuthUser | null,
  accessToken: null as string | null,
  isInitializing: false,
  connectionError: null as string | null,
  bootstrapError: null as string | null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  refresh: vi.fn(),
  retrySession: vi.fn(),
  fetchWithAuth: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => mockAuthState,
}));

const sampleUser: AuthUser = {
  id: "01950000-0000-7000-8000-000000000001",
  email: "student@astanait.edu.kz",
  display_name: "Әсем Қасымова",
  role: "student",
  status: "active",
  group_id: "SE-2301",
  created_at: "2026-12-01T00:00:00Z",
};

describe("auth pages outage and sign-out states", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    mockAuthState.user = null;
    mockAuthState.accessToken = null;
    mockAuthState.isInitializing = false;
    mockAuthState.connectionError = null;
    mockAuthState.bootstrapError = null;
    mockAuthState.signIn.mockReset();
    mockAuthState.signOut.mockReset();
    mockAuthState.refresh.mockReset();
    mockAuthState.retrySession.mockReset();
    mockAuthState.fetchWithAuth.mockReset();
    mockAuthState.fetchWithAuth.mockResolvedValue(
      new Response(JSON.stringify({ items: [], next_cursor: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("shows Cannot reach the server with Retry instead of login form on bootstrap outage", async () => {
    const user = userEvent.setup();
    mockAuthState.bootstrapError =
      "Cannot reach the server. Please check your connection and try again.";

    render(<LoginPage />);

    expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server");
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockAuthState.retrySession).toHaveBeenCalledTimes(1);
  });

  it("shows Cannot reach the server with Retry on dashboard without redirecting to /login", async () => {
    const user = userEvent.setup();
    mockAuthState.bootstrapError =
      "Cannot reach the server. Please check your connection and try again.";

    render(<DashboardPage />);

    expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server");
    expect(replaceMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockAuthState.retrySession).toHaveBeenCalledTimes(1);
  });

  it("keeps dashboard user visible and shows Retry banner on connectionError", async () => {
    const user = userEvent.setup();
    mockAuthState.user = sampleUser;
    mockAuthState.connectionError = "Unable to reach the authentication service.";

    render(<DashboardPage />);

    expect(screen.getByText(/Welcome, Әсем Қасымова/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to reach the authentication service.",
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockAuthState.retrySession).toHaveBeenCalledTimes(1);
  });

  it("keeps user on dashboard with Retry when sign-out fails, then reloads /login after retry succeeds", async () => {
    const user = userEvent.setup();
    const locationReplaceSpy = vi
      .spyOn(authNavigation, "replaceLocation")
      .mockImplementation(() => {});
    mockAuthState.user = sampleUser;
    mockAuthState.signOut
      .mockRejectedValueOnce(new AuthApiError("Service unavailable", 503))
      .mockResolvedValueOnce(undefined);

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You are still signed in.");
    expect(alert).toHaveTextContent("Service unavailable");
    expect(locationReplaceSpy).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Welcome, Әсем Қасымова/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(mockAuthState.signOut).toHaveBeenCalledTimes(2);
      expect(locationReplaceSpy).toHaveBeenCalledWith("/login");
    });
    locationReplaceSpy.mockRestore();
  });

  it("navigates to /login when user becomes null after cross-tab sign-out", async () => {
    mockAuthState.user = sampleUser;
    const { rerender } = render(<DashboardPage />);
    expect(replaceMock).not.toHaveBeenCalled();

    mockAuthState.user = null;
    rerender(<DashboardPage />);

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
  });
});
