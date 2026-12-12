import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import {
  forgotPassword,
  getMe,
  loginUser,
  logoutAll,
  logoutUser,
  refreshToken,
  registerUser,
  resendVerificationEmail,
  resetPassword,
  verifyEmail,
} from "./studentAuthApi.js";

const initialState = {
  successMessage: null,
  loginUser: null,
  registration: null,

  loginStatus: "idle",
  loginErrors: null,
  loggedInStatus: "idle",
  loggedInErrors: null,
  currentUserRequestId: null,

  logoutStatus: "idle",
  logoutErrors: null,
  logoutAllStatus: "idle",
  logoutAllErrors: null,
  refreshTokenStatus: "idle",
  refreshTokenError: null,

  registerUserStatus: "idle",
  registerUserError: null,
  verifyEmailStatus: "idle",
  verifyEmailError: null,
  resendVerificationEmailStatus: "idle",
  resendVerificationEmailError: null,

  forgotPasswordStatus: "idle",
  forgotPasswordError: null,
  resetPasswordStatus: "idle",
  resetPasswordError: null,
};

export const loginThunk = createAsyncThunk("studentAuth/login", loginUser);
export const logoutThunk = createAsyncThunk("studentAuth/logout", logoutUser);
export const logoutAllThunk = createAsyncThunk("studentAuth/logout-all", logoutAll);
export const getCurrentUserThunk = createAsyncThunk("studentAuth/me", getMe);
export const refreshTokenThunk = createAsyncThunk("studentAuth/refresh-token", refreshToken);
export const registerUserThunk = createAsyncThunk("studentAuth/register/student", registerUser);
export const verifyEmailThunk = createAsyncThunk("studentAuth/verify-email", verifyEmail);
export const resendVerificationEmailThunk = createAsyncThunk(
  "studentAuth/resend-verification-email",
  resendVerificationEmail,
);
export const forgotPasswordThunk = createAsyncThunk("studentAuth/forgot-password", forgotPassword);
export const resetPasswordThunk = createAsyncThunk("studentAuth/reset-password", resetPassword);

function resetField(field) {
  return (state) => {
    state[field] = initialState[field];
  };
}

function clearSession(state) {
  state.loginUser = null;
  state.currentUserRequestId = null;
  state.loggedInStatus = "idle";
  state.loggedInErrors = null;
  state.loginStatus = "idle";
  state.loginErrors = null;
}

function addRequestCases(builder, thunk, status, error, onSuccess) {
  builder
    .addCase(thunk.pending, (state) => {
      state[status] = "pending";
      state[error] = null;
      state.successMessage = null;
    })
    .addCase(thunk.fulfilled, (state, action) => {
      state[status] = "fulfilled";
      state[error] = null;
      state.successMessage = action.payload.message;
      onSuccess?.(state, action.payload);
    })
    .addCase(thunk.rejected, (state, action) => {
      state[status] = "rejected";
      state[error] = action.error.message;
      state.successMessage = null;
    });
}

const studentAuthSlice = createSlice({
  name: "studentAuth",
  initialState,
  reducers: {
    resetAuthSuccessMessage: resetField("successMessage"),
    resetLoginStatus: resetField("loginStatus"),
    resetLoginErrors: resetField("loginErrors"),
    resetLoginUser: clearSession,
    resetLoggedInStatus: resetField("loggedInStatus"),
    resetLoggedInErrors: resetField("loggedInErrors"),
    resetLogoutStatus: resetField("logoutStatus"),
    resetLogoutErrors: resetField("logoutErrors"),
    resetLogoutAllStatus: resetField("logoutAllStatus"),
    resetLogoutAllErrors: resetField("logoutAllErrors"),
    resetRefreshTokenStatus: resetField("refreshTokenStatus"),
    resetRefreshTokenErrors: resetField("refreshTokenError"),
    resetRegisterUserStatus: resetField("registerUserStatus"),
    resetRegisterUserErrors: resetField("registerUserError"),
    resetRegistration: resetField("registration"),
    resetVerifyEmailStatus: resetField("verifyEmailStatus"),
    resetVerifyEmailErrors: resetField("verifyEmailError"),
    resetResendVerificationEmailStatus: resetField("resendVerificationEmailStatus"),
    resetResendVerificationEmailErrors: resetField("resendVerificationEmailError"),
    resetForgotPasswordStatus: resetField("forgotPasswordStatus"),
    resetForgotPasswordErrors: resetField("forgotPasswordError"),
    resetResetPasswordStatus: resetField("resetPasswordStatus"),
    resetResetPasswordErrors: resetField("resetPasswordError"),
  },
  extraReducers: (builder) => {
    addRequestCases(builder, loginThunk, "loginStatus", "loginErrors", (state, { user }) => {
      state.loginUser = user;
      state.registration = null;
      state.currentUserRequestId = null;
      state.loggedInStatus = "idle";
      state.loggedInErrors = null;
    });
    addRequestCases(builder, logoutThunk, "logoutStatus", "logoutErrors");
    addRequestCases(builder, logoutAllThunk, "logoutAllStatus", "logoutAllErrors", clearSession);
    addRequestCases(builder, refreshTokenThunk, "refreshTokenStatus", "refreshTokenError");
    addRequestCases(
      builder,
      registerUserThunk,
      "registerUserStatus",
      "registerUserError",
      (state, { email, requiresVerification }) => {
        state.registration = { email, requiresVerification };
      },
    );
    addRequestCases(
      builder,
      verifyEmailThunk,
      "verifyEmailStatus",
      "verifyEmailError",
      (state, { email, emailVerified }) => {
        if (state.registration?.email === email) {
          state.registration.requiresVerification = !emailVerified;
        }
        if (state.loginUser?.email === email) state.loginUser.emailVerified = emailVerified;
      },
    );
    addRequestCases(
      builder,
      resendVerificationEmailThunk,
      "resendVerificationEmailStatus",
      "resendVerificationEmailError",
    );
    addRequestCases(builder, forgotPasswordThunk, "forgotPasswordStatus", "forgotPasswordError");
    addRequestCases(
      builder,
      resetPasswordThunk,
      "resetPasswordStatus",
      "resetPasswordError",
      clearSession,
    );

    // A late profile response must not restore a user after logout or a new login.
    builder
      .addCase(getCurrentUserThunk.pending, (state, action) => {
        state.currentUserRequestId = action.meta.requestId;
        state.loggedInStatus = "pending";
        state.loggedInErrors = null;
      })
      .addCase(getCurrentUserThunk.fulfilled, (state, action) => {
        if (state.currentUserRequestId !== action.meta.requestId) return;
        state.currentUserRequestId = null;
        state.loggedInStatus = "fulfilled";
        state.loginUser = action.payload.user;
      })
      .addCase(getCurrentUserThunk.rejected, (state, action) => {
        if (state.currentUserRequestId !== action.meta.requestId) return;
        state.currentUserRequestId = null;
        state.loggedInStatus = "rejected";
        state.loggedInErrors = action.error.message;
        state.loginUser = null;
      })
      // Sign out locally immediately, even if clearing the cookie fails.
      .addMatcher(logoutThunk.pending.match, clearSession)
      .addMatcher(
        (action) =>
          (refreshTokenThunk.rejected.match(action) || logoutAllThunk.rejected.match(action)) &&
          action.error.code === "401",
        clearSession,
      );
  },
});

export const {
  resetAuthSuccessMessage,
  resetLoginStatus,
  resetLoginErrors,
  resetLoginUser,
  resetLoggedInStatus,
  resetLoggedInErrors,
  resetLogoutStatus,
  resetLogoutErrors,
  resetLogoutAllStatus,
  resetLogoutAllErrors,
  resetRefreshTokenStatus,
  resetRefreshTokenErrors,
  resetRegisterUserStatus,
  resetRegisterUserErrors,
  resetRegistration,
  resetVerifyEmailStatus,
  resetVerifyEmailErrors,
  resetResendVerificationEmailStatus,
  resetResendVerificationEmailErrors,
  resetForgotPasswordStatus,
  resetForgotPasswordErrors,
  resetResetPasswordStatus,
  resetResetPasswordErrors,
} = studentAuthSlice.actions;

export const selectAuthSuccessMsg = (state) => state.studentAuth.successMessage;
export const selectLoginUser = (state) => state.studentAuth.loginUser;
export const selectLoginStatus = (state) => state.studentAuth.loginStatus;
export const selectLoginErrors = (state) => state.studentAuth.loginErrors;
export const selectLoggedInStatus = (state) => state.studentAuth.loggedInStatus;
export const selectLoggedInErrors = (state) => state.studentAuth.loggedInErrors;
export const selectLogoutStatus = (state) => state.studentAuth.logoutStatus;
export const selectLogoutErrors = (state) => state.studentAuth.logoutErrors;
export const selectLogoutAllStatus = (state) => state.studentAuth.logoutAllStatus;
export const selectLogoutAllErrors = (state) => state.studentAuth.logoutAllErrors;
export const selectRefreshTokenStatus = (state) => state.studentAuth.refreshTokenStatus;
export const selectRefreshTokenErrors = (state) => state.studentAuth.refreshTokenError;
export const selectRegistration = (state) => state.studentAuth.registration;
export const selectRegisterUserStatus = (state) => state.studentAuth.registerUserStatus;
export const selectRegisterUserErrors = (state) => state.studentAuth.registerUserError;
export const selectVerifyEmailStatus = (state) => state.studentAuth.verifyEmailStatus;
export const selectVerifyEmailErrors = (state) => state.studentAuth.verifyEmailError;
export const selectResendVerificationEmailStatus = (state) =>
  state.studentAuth.resendVerificationEmailStatus;
export const selectResendVerificationEmailErrors = (state) =>
  state.studentAuth.resendVerificationEmailError;
export const selectForgotPasswordStatus = (state) => state.studentAuth.forgotPasswordStatus;
export const selectForgotPasswordErrors = (state) => state.studentAuth.forgotPasswordError;
export const selectResetPasswordStatus = (state) => state.studentAuth.resetPasswordStatus;
export const selectResetPasswordErrors = (state) => state.studentAuth.resetPasswordError;

export default studentAuthSlice.reducer;
