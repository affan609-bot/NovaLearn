import jwt from "jsonwebtoken";

/**
 * Short-lived token that proves "this email passed OTP verification".
 * Used exactly once, right before the action (signup / password reset).
 */
const TTL = "15m";

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET is not defined in .env file");
  return s;
};

/**
 * @param {string} email
 * @param {"signup"|"reset"} purpose
 */
const issueToken = (email, purpose) =>
  jwt.sign({ purpose, email: email.toLowerCase() }, secret(), { expiresIn: TTL });

/**
 * @returns {string|null} verified email, or null if invalid/expired/wrong purpose
 */
const verifyToken = (token, purpose) => {
  try {
    const decoded = jwt.verify(token, secret());
    if (decoded.purpose !== purpose || !decoded.email) return null;
    return decoded.email;
  } catch {
    return null;
  }
};

// convenience wrappers
const issueSignupToken = (email) => issueToken(email, "signup");
const verifySignupToken = (token) => verifyToken(token, "signup");
const issueResetToken = (email) => issueToken(email, "reset");
const verifyResetToken = (token) => verifyToken(token, "reset");

export {
  issueToken,
  verifyToken,
  issueSignupToken,
  verifySignupToken,
  issueResetToken,
  verifyResetToken,
};
