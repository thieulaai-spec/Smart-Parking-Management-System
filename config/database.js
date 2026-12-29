const mongoose = require("mongoose");

module.exports.connect = async () => {
  const mongoUrl =
    process.env.MONGO_URL || "mongodb://127.0.0.1:27017/smart-parking";
  try {
    await mongoose.connect(mongoUrl);
    console.log("MongoDB connected successfully.");
  } catch (error) {
    console.error("MongoDB connection error:", error.message);
    process.exit(1);
  }
};
