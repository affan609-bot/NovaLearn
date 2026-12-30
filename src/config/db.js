import mongoose from "mongoose";

let connecting = null;

/**
 * Connection ko cache karo — har request par naya connection mat banao
 * (Vercel serverless me har function cold start hota hai).
 */
export const connectDB = async () => {
  // already connected
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!connecting) {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI is not defined in .env file");

    connecting = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10_000 })
      .catch((err) => {
        connecting = null; // retry next time
        throw err;
      });
  }

  await connecting;
  return mongoose.connection;
};

/**
 * Har request se pehle DB connection ensure karta hai.
 */
export const ensureDb = async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
};

export default connectDB;
