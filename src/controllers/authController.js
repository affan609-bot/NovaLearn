import User from "../models/userModel.js";
import generateToken from "../utils/generateToken.js";

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: "false",
        message: "Please provide email and password",
      });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+password"
    );

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        status: "false",
        message: "Invalid email or password",
      });
    }

    return res.status(200).json({
      status: "true",
      message: "Login successful",
      data: {
        user,
        token: generateToken(user.userId),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get logged in user profile
 * @route   GET /api/auth/me
 * @access  Private (Bearer token)
 */
const getMe = async (req, res, next) => {
  try {
    const user = await User.findOne({ userId: req.user.userId });

    if (!user) {
      return res.status(404).json({
        status: "false",
        message: "User not found",
      });
    }

    return res.status(200).json({
      status: "true",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

export { login, getMe };
