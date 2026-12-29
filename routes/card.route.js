const express = require("express");
const ParkingCard = require("../models/card.model");
const ParkingSession = require("../models/session.model");

const router = express.Router();

const HOURLY_RATE_VND = Number(process.env.HOURLY_RATE_VND || 5000);

function isActiveMember(card, now) {
  if (!card || card.type !== "member") return false;
  if (!card.member_start || !card.member_end) return true;
  return now >= card.member_start && now <= card.member_end;
}

function calculateFee(timeIn, timeOut, card) {
  if (isActiveMember(card, timeOut)) {
    return 0;
  }
  const durationMs = Math.max(0, timeOut.getTime() - timeIn.getTime());
  const hours = Math.max(1, Math.ceil(durationMs / (1000 * 60 * 60)));
  return hours * HOURLY_RATE_VND;
}

async function handleParkIn(cardId) {
  let card = await ParkingCard.findOne({ card_id: cardId });
  if (!card) {
    card = await ParkingCard.create({ card_id: cardId, type: "guest" });
  }

  const activeSession = await ParkingSession.findOne({
    card_id: cardId,
    in: true,
  });
  if (activeSession) {
    return {
      status: 409,
      body: { message: "Card is already parked in", session: activeSession },
    };
  }

  const session = await ParkingSession.create({
    card_id: cardId,
    in: true,
    time_in: new Date(),
  });

  return {
    status: 201,
    body: { message: "Vehicle parked in", session },
  };
}

async function handleParkOut(cardId) {
  const activeSession = await ParkingSession.findOne({
    card_id: cardId,
    in: true,
  });
  if (!activeSession) {
    return {
      status: 404,
      body: { message: "No active parking session found for this card" },
    };
  }

  const card = await ParkingCard.findOne({ card_id: cardId });
  const now = new Date();
  const cost = calculateFee(activeSession.time_in, now, card);

  activeSession.in = false;
  activeSession.time_out = now;
  activeSession.cost = cost;
  await activeSession.save();

  return {
    status: 200,
    body: { message: "Vehicle parked out", cost, session: activeSession },
  };
}

// GET /card - list all registered cards
router.get("/", async (req, res) => {
  try {
    const cards = await ParkingCard.find().sort({ createdAt: -1 });
    return res.json(cards);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// GET /card/session - list all parking sessions (newest first)
router.get("/session", async (req, res) => {
  try {
    const sessions = await ParkingSession.find().sort({ time_in: -1 });
    return res.json(sessions);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// PUT /card/:card_id - create or update a card
router.put("/:card_id", async (req, res) => {
  try {
    const cardId = req.params.card_id.trim();
    const { type, name, address, member_start, member_end } = req.body;

    const updateData = {
      card_id: cardId,
      type: type === "member" ? "member" : "guest",
      name: name || "",
      address: address || "",
      member_start: member_start ? new Date(member_start) : null,
      member_end: member_end ? new Date(member_end) : null,
    };

    const card = await ParkingCard.findOneAndUpdate(
      { card_id: cardId },
      updateData,
      { new: true, upsert: true, runValidators: true }
    );

    return res.json({ message: "Card saved successfully", card });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// DELETE /card/:card_id - delete a card
router.delete("/:card_id", async (req, res) => {
  try {
    const deleted = await ParkingCard.findOneAndDelete({
      card_id: req.params.card_id.trim(),
    });
    if (!deleted) {
      return res.status(404).json({ message: "Card not found" });
    }
    return res.json({ message: "Card deleted successfully" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// POST /card/parkin
router.post("/parkin", async (req, res) => {
  try {
    const cardId = (req.body.card_id || "").trim();
    if (!cardId) {
      return res.status(400).json({ message: "card_id is required" });
    }
    const result = await handleParkIn(cardId);
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// POST /card/parkout
router.post("/parkout", async (req, res) => {
  try {
    const cardId = (req.body.card_id || "").trim();
    if (!cardId) {
      return res.status(400).json({ message: "card_id is required" });
    }
    const result = await handleParkOut(cardId);
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// POST /card/parkinout - toggle entry/exit for ESP32 RFID readers
router.post("/parkinout", async (req, res) => {
  try {
    const cardId = (req.body.card_id || "").trim();
    if (!cardId) {
      return res.status(400).json({ message: "card_id is required" });
    }
    const activeSession = await ParkingSession.findOne({
      card_id: cardId,
      in: true,
    });
    const result = activeSession
      ? await handleParkOut(cardId)
      : await handleParkIn(cardId);
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

module.exports = router;
