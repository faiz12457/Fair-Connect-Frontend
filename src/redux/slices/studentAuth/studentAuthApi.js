import api, { refreshAccessToken } from "../../../../api.js";

const errorMessages = {
  400: "Invalid request. Check your details or link and try again.",
  401: "Your session has expired. Please log in again.",
  403: "Access denied. Check your account and email verification.",
  409: "This email or roll number is already registered.",
};

async function request(promise) {
  try {
    const { data: result } = await promise;
    if (!result?.success || !result.data) {
      throw new Error(result?.message || "Unexpected authentication response.");
    }
    return { ...result.data, message: result.message };
  } catch (error) {
    if (!error.response) throw error;

    // Express sometimes sends an HTML error page instead of a JSON message.
    const { status, data } = error.response;
    // Match known public errors without displaying Express HTML or stack traces.
    const detail = typeof data === "string" ? data.match(/<pre>ApiError: ([^<\n]+)/)?.[1] : data?.message;
    const known = [
      "Invalid email or password.", "Please verify your email before logging in.",
      "Your account is suspended or disabled.", "An account with this email already exists.",
      "This roll number is already registered.", "TOKEN_INVALID", "TOKEN_EXPIRED",
      "TOKEN_SUPERSEDED", "ALREADY_VERIFIED", "Invalid or expired password reset link.",
    ];
    const message = data?.message || (known.includes(detail) && detail) ||
      errorMessages[status] || `Request failed (${status}).`;
    const failure = new Error(message);
    failure.code = String(status);
    throw failure;
  }
}

function post(path, data) {
  return request(api.post(`/auth/${path}`, data, { skipAuth: true }));
}

function bearerConfig(token) {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
}

export function registerUser({ name, email, rollNo, department, password, agree }) {
  return post("register/student", { name, email, rollNo, department, password, agree });
}

export function verifyEmail({ token }) {
  return post("verify-email", { token });
}

export function resendVerificationEmail({ email }) {
  return post("resend-verification-email", { email });
}

export async function loginUser({ email, password }) {
  const result = await post("login", { email, password });
  if (!result.accessToken) throw new Error("Missing access token in authentication response.");
  localStorage.setItem("accessToken", result.accessToken);
  return result;
}

export function refreshToken() {
  return request(refreshAccessToken());
}

export function getMe(token) {
  return request(api.get("/auth/me", bearerConfig(token)));
}

export function logoutUser() {
  localStorage.removeItem("accessToken");
  return post("logout");
}

export async function logoutAll(token) {
  const result = await request(api.post("/auth/logout-all", undefined, bearerConfig(token)));
  localStorage.removeItem("accessToken");
  return result;
}

export function forgotPassword({ email }) {
  return post("forgot-password", { email });
}

export async function resetPassword({ token, password }) {
  const result = await post("reset-password", { token, password });
  localStorage.removeItem("accessToken");
  return result;
}
