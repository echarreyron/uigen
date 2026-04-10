import { describe, test, expect, vi, beforeEach } from "vitest";

// Mock server-only (it throws when imported outside server context)
vi.mock("server-only", () => ({}));

// Mock next/headers cookies
const mockCookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};
vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

// Mock jose
const mockSign = vi.fn().mockResolvedValue("mock-jwt-token");
const mockSetProtectedHeader = vi.fn().mockReturnThis();
const mockSetExpirationTime = vi.fn().mockReturnThis();
const mockSetIssuedAt = vi.fn().mockReturnThis();

vi.mock("jose", () => ({
  SignJWT: vi.fn().mockImplementation(() => ({
    setProtectedHeader: mockSetProtectedHeader,
    setExpirationTime: mockSetExpirationTime,
    setIssuedAt: mockSetIssuedAt,
    sign: mockSign,
  })),
  jwtVerify: vi.fn(),
}));

import { createSession } from "@/lib/auth";
import { SignJWT } from "jose";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createSession", () => {
  test("creates a JWT and sets an httpOnly cookie", async () => {
    await createSession("user-123", "test@example.com");

    expect(SignJWT).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-123",
        email: "test@example.com",
        expiresAt: expect.any(Date),
      })
    );
    expect(mockSetProtectedHeader).toHaveBeenCalledWith({ alg: "HS256" });
    expect(mockSetExpirationTime).toHaveBeenCalledWith("7d");
    expect(mockSetIssuedAt).toHaveBeenCalled();
    expect(mockSign).toHaveBeenCalled();

    expect(mockCookieStore.set).toHaveBeenCalledWith(
      "auth-token",
      "mock-jwt-token",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        expires: expect.any(Date),
      })
    );
  });

  test("sets secure flag based on NODE_ENV", async () => {
    const originalEnv = process.env.NODE_ENV;

    process.env.NODE_ENV = "production";
    await createSession("user-123", "test@example.com");
    expect(mockCookieStore.set).toHaveBeenCalledWith(
      "auth-token",
      "mock-jwt-token",
      expect.objectContaining({ secure: true })
    );

    vi.clearAllMocks();
    process.env.NODE_ENV = "development";
    await createSession("user-123", "test@example.com");
    expect(mockCookieStore.set).toHaveBeenCalledWith(
      "auth-token",
      "mock-jwt-token",
      expect.objectContaining({ secure: false })
    );

    process.env.NODE_ENV = originalEnv;
  });
});

