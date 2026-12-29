# Smart Parking Management System

Two-gate smart parking project using an ESP32 (FreeRTOS) with two MFRC522 RFID readers, gate servos, and an I2C LCD connected to a Node.js/Express + MongoDB backend.

## Structure

```text
Smart-Parking-Management-System/
├── index.js                 # Express server entrypoint
├── config/database.js       # MongoDB connection
├── models/
│   ├── card.model.js        # ParkingCard schema (guest / member)
│   └── session.model.js     # ParkingSession schema (in, time_in, time_out, cost)
├── routes/
│   ├── index.route.js
│   └── card.route.js        # Card CRUD and parkin/parkout/parkinout routes
├── RTOS.ino                 # ESP32 FreeRTOS firmware
├── index.html               # Create/update parking card page
├── parkingCardList.html     # Card and session list page
├── testParking.html         # Manual API test page
└── .env.example
```

## API Endpoints

- `GET /card` - list parking cards
- `GET /card/session` - list parking sessions (newest first)
- `PUT /card/:card_id` - create or update a card
- `DELETE /card/:card_id` - delete a card
- `POST /card/parkin` - record vehicle entry (`card_id`)
- `POST /card/parkout` - record vehicle exit and calculate fee
- `POST /card/parkinout` - toggle entry/exit (called by ESP32)

## Setup

### Backend
```bash
npm install
cp .env.example .env
npm start
```
Open `parkingCardList.html`, `index.html`, or `testParking.html` in a browser while the API runs on port 3000.

### ESP32 Firmware (`RTOS.ino`)
Replace `YOUR_WIFI_SSID`, `YOUR_WIFI_PASSWORD`, and `YOUR_SERVER_IP` before flashing.

## Notes
- `RTOS.ino` uses FreeRTOS mutexes for the shared SPI bus, I2C LCD, and Wi-Fi client, and releases the Wi-Fi lock before waiting on the gate servo (`vTaskDelay`).
