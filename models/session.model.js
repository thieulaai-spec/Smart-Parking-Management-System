const mongoose = require("mongoose");

const parkingSessionSchema = new mongoose.Schema(
  {
    card_id: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    in: {
      type: Boolean,
      default: true,
    },
    time_in: {
      type: Date,
      default: Date.now,
    },
    time_out: {
      type: Date,
      default: null,
    },
    cost: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("ParkingSession", parkingSessionSchema);
