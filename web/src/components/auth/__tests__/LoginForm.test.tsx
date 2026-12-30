import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "../LoginForm";
import { AuthApiError } from "@/lib/auth/api";

const replaceMock = vi.fn();
const signInMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ signIn: signInMock }),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    signInMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows validation errors for empty email and password", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter your university email address.",
    );

    await user.type(screen.getByLabelText("Email"), "student@astanait.edu.kz");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your password.");
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("redirects to /dashboard and resets inputs and submitting state after sign-in", async () => {
    const user = userEvent.setup();
    signInMock.mockResolvedValueOnce({ access_token: "tok" });
    render(<LoginForm />);

    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");
    await user.type(emailInput, " student@astanait.edu.kz ");
    await user.type(passwordInput, "secret");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(signInMock).toHaveBeenCalledWith("student@astanait.edu.kz", "secret");
      expect(replaceMock).toHaveBeenCalledWith("/dashboard");
    });

    expect(emailInput).toHaveValue("");
    expect(passwordInput).toHaveValue("");
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("renders invalid_credentials error in alert and clears password", async () => {
    const user = userEvent.setup();
    signInMock.mockRejectedValueOnce(
      new AuthApiError("Incorrect email or password.", 401, {
        code: "invalid_credentials",
      }),
    );
    render(<LoginForm />);

    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");
    await user.type(emailInput, "student@astanait.edu.kz");
    await user.type(passwordInput, "wrong");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect email or password.",
    );
    expect(passwordInput).toHaveValue("");
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(emailInput).toHaveValue("student@astanait.edu.kz");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
