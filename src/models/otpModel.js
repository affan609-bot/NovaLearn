import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    // sha256 hash of the 6-digit code (plain code kabhi store nahi)
    code: { type: String, required: true },
    // 'signup' = account banane ke liye, 'reset' = password reset ke liye
    purpose: {
      type: String,
      enum: ["signup", "reset"],
      default: "signup",
      index: true,
    },
    attempts: { type: Number, default: 0, max: 6 },
    verified: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Mongo apne aap expired docs delete kar dega
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Otp = mongoose.model("Otp", otpSchema);

export default Otp;
