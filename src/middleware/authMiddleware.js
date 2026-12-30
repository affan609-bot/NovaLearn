import jwt from "jsonwebtoken";
import User from "../models/userModel.js";

/**
 * Protects routes: verifies the Bearer token and attaches req.user
 */
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        status: "false",
        message: "Not authorized, no token provided",
      });
    }

    const token = authHeader.split(" ")[1];
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET is not defined in .env file");
    }

    const decoded = jwt.verify(token, secret);

    const user = await User.findOne({ userId: decoded.userId });
    if (!user) {
      return res.status(401).json({
        status: "false",
        message: "User no longer exists",
      });
    }

    req.user = { userId: user.userId, email: user.email };
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        status: "false",
        message: "Not authorized, invalid token",
      });
    }
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        status: "false",
        message: "Session expired, please login again",
      });
    }
    next(error);
  }
};

export { protect };
