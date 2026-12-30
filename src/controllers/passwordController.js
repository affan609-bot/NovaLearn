import User from "../models/userModel.js";
import Otp from "../models/otpModel.js";
import { verifyResetToken } from "../utils/signupToken.js";

/**
 * @desc  Step 3 of forgot-password — naya password set karo
 * @route POST /api/auth/reset-password
 * @access Public (resetToken required — OTP verify ke baad milta hai)
 */
const resetPassword = async (req, res, next) => {
  try {
    const { resetToken, password } = req.body;

    if (!password || String(password).length < 6) {
      return res.status(400).json({
        status: "false",
        message: "New password must be at least 6 characters",
      });
    }

    if (!resetToken) {
      return res.status(400).json({
        status: "false",
        message: "Reset token is required — please verify your email first",
      });
    }

    // Token verify — purpose "reset" hi chalega (signup wala yahan kaam nahi karega)
    const email = verifyResetToken(resetToken);
    if (!email) {
      return res.status(401).json({
        status: "false",
        message: "Verification expired — please request a new code",
      });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(404).json({
        status: "false",
        message: "Account no longer exists",
      });
    }

    // pre-save hook isi ko hash kar dega (bcrypt)
    user.password = String(password);
    await user.save();

    // reset OTPs ab kaam ke nahi
    await Otp.deleteMany({ email, purpose: "reset" });

    return res.status(200).json({
      status: "true",
      message: "Password updated — please login with your new password",
    });
  } catch (error) {
    next(error);
  }
};

export { resetPassword };
