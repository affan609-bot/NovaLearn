import { Router } from "express";
import { login, getMe } from "../controllers/authController.js";
import { requestOtp, verifyOtp, signup } from "../controllers/otpController.js";
import { resetPassword } from "../controllers/passwordController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = Router();

/* ---------- OTP based signup (3 steps) ---------- */
router.post("/otp/request", requestOtp); // 1. email → send code
router.post("/otp/verify", verifyOtp); // 2. code → signupToken
router.post("/signup", signup); // 3. token + name + password → account

/* ---------- forgot / reset password (3 steps) ---------- */
router.post("/forgot-password", (req, res, next) => {
  req.body.purpose = "reset"; // hamesha reset hi hoga yahan
  requestOtp(req, res, next);
}); // 1. email → send code
// step 2 reuse: POST /otp/verify { email, code, purpose:"reset" } → resetToken
router.post("/reset-password", resetPassword); // 3. token + new password

/* ---------- login / profile ---------- */
router.post("/login", login);
router.get("/me", protect, getMe);

export default router;
