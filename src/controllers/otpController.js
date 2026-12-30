import crypto from "crypto";
import Otp from "../models/otpModel.js";
import User from "../models/userModel.js";
import sendMail from "../utils/sendMail.js";
import { issueToken, verifyToken } from "../utils/signupToken.js";

const OTP_LENGTH = 6;
const OTP_TTL_SECONDS = 30; // ⏱️ OTP 30 second me expire
const MAX_ATTEMPTS = 5; // wrong tries
const RESEND_COOLDOWN_MS = 10_000; // resend pe 10s ka gap
const MAX_REQUESTS_PER_WINDOW = 5; // 10 min me max 5 emails

/* ---------- in-memory rate limiting (single process ke liye) ---------- */
const requestLog = new Map(); // email -> [timestamps]

const canRequest = (email) => {
  const now = Date.now();
  const list = (requestLog.get(email) || []).filter(
    (t) => now - t < 10 * 60 * 1000
  );

  if (list.length >= MAX_REQUESTS_PER_WINDOW) {
    return { ok: false, message: "Too many code requests — try again in 10 minutes" };
  }

  const last = list[list.length - 1];
  if (last && now - last < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - last)) / 1000);
    return { ok: false, message: `Please wait ${wait}s before resending` };
  }

  requestLog.set(email, [...list, now]);
  return { ok: true };
};

/* ---------- helpers ---------- */

// Code seedha store nahi: sha256 hash
export const hashCode = (email, code) =>
  crypto
    .createHash("sha256")
    .update(`${email.toLowerCase()}:${code}:${process.env.JWT_SECRET}`)
    .digest("hex");

const isValidEmail = (email) => /^\S+@\S+\.\S+$/.test(email);

const maskEmail = (email) => {
  const [user, domain] = email.split("@");
  const head = user.slice(0, Math.min(2, user.length));
  return `${head}${"*".repeat(Math.max(user.length - 2, 1))}@${domain}`;
};

const generateCode = () =>
  crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, "0");

const emailTemplate = (code, purpose = "signup") => `
  <div style="font-family:Inter,Arial,sans-serif;background:#0c1226;padding:36px 20px;border-radius:16px;color:#eef1fb">
    <div style="max-width:420px;margin:0 auto;text-align:center">
      <div style="display:inline-grid;place-items:center;width:48px;height:48px;border-radius:13px;
                  background:linear-gradient(135deg,#5b8cff,#8b5bff);font-weight:800">NL</div>
      <h2 style="margin:18px 0 6px;font-size:20px">${
        purpose === "reset" ? "Reset your password" : "Verify your email"
      }</h2>
      <p style="color:#97a1c4;font-size:14px;line-height:1.6">
        ${
          purpose === "reset"
            ? "Use this code to set a new password for your NovaLearn account."
            : "Use this code to complete your NovaLearn signup."
        }
        <strong style="color:#ff5c7a">It expires in ${OTP_TTL_SECONDS} seconds</strong> — be quick!
      </p>
      <div style="margin:26px 0;letter-spacing:10px;font-size:34px;font-weight:800;
                  background:linear-gradient(135deg,#5b8cff,#22d3ee);-webkit-background-clip:text;
                  background-clip:text;color:#fff">${code}</div>
      <p style="color:#6b769c;font-size:12px">
        If you didn't request this, you can safely ignore this email.
      </p>
    </div>
  </div>`;

/* ---------- controller ---------- */

/**
 * @desc  Step 1 — email bhejo, OTP jaata hai (yahi "resend" bhi hai)
 * @route POST /api/auth/otp/request
 * @access Public
 */
const requestOtp = async (req, res, next) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    // purpose: "signup" (default) ya "reset" (forgot password)
    const purpose = req.body?.purpose === "reset" ? "reset" : "signup";

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: "false",
        message: "Please provide a valid email address",
      });
    }

    const existing = await User.findOne({ email });

    if (purpose === "signup") {
      if (existing) {
        return res.status(409).json({
          status: "false",
          message: "This email is already registered — please login instead",
        });
      }
    } else {
      // forgot-password: account hona zaroori hai
      if (!existing) {
        return res.status(404).json({
          status: "false",
          message: "No account found with this email",
        });
      }
    }

    const limit = canRequest(email);
    if (!limit.ok) {
      return res.status(429).json({ status: "false", message: limit.message });
    }

    const code = generateCode();

    // Purane (unverified) OTPs hata do — naya code hi chalega
    await Otp.deleteMany({ email, verified: false });
    await Otp.create({
      email,
      purpose,
      code: hashCode(email, code),
      expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
    });

    const { dev } = await sendMail({
      to: email,
      subject: `${code} is your NovaLearn verification code`,
      text: `Your NovaLearn verification code is ${code}. It expires in ${OTP_TTL_SECONDS} seconds.`,
      html: emailTemplate(code, purpose),
    });

    return res.status(200).json({
      status: "true",
      message: `Verification code sent to ${maskEmail(email)}`,
      data: {
        maskedEmail: maskEmail(email),
        expiresIn: OTP_TTL_SECONDS, // frontend isi se countdown chalayega
        purpose,
        devMode: dev, // true = SMTP not configured, code server console par print
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc  Step 2 — OTP verify karo, signupToken lo
 * @route POST /api/auth/otp/verify
 * @access Public
 */
const verifyOtp = async (req, res, next) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    const code = String(req.body?.code || "").trim();
    const purpose = req.body?.purpose === "reset" ? "reset" : "signup";

    if (!isValidEmail(email)) {
      return res.status(400).json({ status: "false", message: "Invalid email" });
    }
    if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) {
      return res
        .status(400)
        .json({ status: "false", message: `Enter the ${OTP_LENGTH}-digit code` });
    }

    const otp = await Otp.findOne({
      email,
      purpose,
      verified: false,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otp) {
      return res.status(400).json({
        status: "false",
        message: "Code expired — please resend a new code",
        data: { expired: true },
      });
    }

    if (otp.attempts >= MAX_ATTEMPTS) {
      await Otp.deleteMany({ email, purpose, verified: false });
      return res.status(429).json({
        status: "false",
        message: "Too many wrong attempts — please resend a new code",
        data: { expired: true },
      });
    }

    if (otp.code !== hashCode(email, code)) {
      otp.attempts += 1;
      await otp.save();
      const left = MAX_ATTEMPTS - otp.attempts;
      return res.status(400).json({
        status: "false",
        message:
          left > 0
            ? `Incorrect code — ${left} attempt${left > 1 ? "s" : ""} left`
            : "Too many wrong attempts — please resend a new code",
      });
    }

    // ✅ Verified — purpose ke hisaab se token
    otp.verified = true;
    await otp.save();

    const token = issueToken(email, purpose);

    return res.status(200).json({
      status: "true",
      message: "Email verified",
      data: {
        token,
        purpose,
        email,
        // dono keys: frontend apna wala use karega
        signupToken: purpose === "signup" ? token : undefined,
        resetToken: purpose === "reset" ? token : undefined,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc  Step 3 — verified token ke saath account banao
 * @route POST /api/auth/signup
 * @access Public (signupToken required)
 */
const signup = async (req, res, next) => {
  try {
    const { name, password, signupToken } = req.body;

    if (!name || !password || !signupToken) {
      return res.status(400).json({
        status: "false",
        message: "Name, password and verified signup token are required",
      });
    }

    const verifiedEmail = verifyToken(signupToken, "signup");
    if (!verifiedEmail) {
      return res.status(401).json({
        status: "false",
        message: "Email verification expired — please verify again",
      });
    }

    const existing = await User.findOne({ email: verifiedEmail });
    if (existing) {
      return res.status(409).json({
        status: "false",
        message: "Email is already registered",
      });
    }

    const { default: generateToken } = await import("../utils/generateToken.js");
    const user = await User.create({ name, email: verifiedEmail, password });

    await Otp.deleteMany({ email: verifiedEmail });

    return res.status(201).json({
      status: "true",
      message: "User registered successfully",
      data: {
        user,
        token: generateToken(user.userId),
      },
    });
  } catch (error) {
    next(error);
  }
};

export { requestOtp, verifyOtp, signup };
