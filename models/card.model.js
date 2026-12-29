const mongoose = require("mongoose");

const parkingCardSchema = new mongoose.Schema(
  {
    card_id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["guest", "member"],
      default: "guest",
    },
    name: {
      type: String,
      default: "",
      trim: true,
    },
    address: {
      type: String,
      default: "",
      trim: true,
    },
    member_start: {
      type: Date,
      default: null,
    },
    member_end: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("ParkingCard", parkingCardSchema);
