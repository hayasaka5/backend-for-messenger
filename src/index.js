import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";
import cors from "cors";

import connectDB from "./config/db.js";
import setupWebSocket from "./ws/ws.js";
import userRoutes from "./routes/authRoutes.js";
import settingRoutes from "./controllers/settingsController.js";

// Загружаем переменные окружения
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Инициализируем сервер
const server = createServer(app);

// Настраиваем WebSocket
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    credentials: true,
  },
  transports: ["websocket"],
});

// Настроим WebSocket поведение
setupWebSocket(io);

// Подключение к MongoDB
connectDB().catch((err) => {
  console.error("❌ Failed to connect to MongoDB:", err);
  process.exit(1);
});

app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json());

// API маршруты
app.use("/api/users", userRoutes);
app.use("/api/settings", settingRoutes); // маршрут вида /api/users/profile-picture

app.get("/", (req, res) => {
  res.send("MongoDB Connected");
});

// Запуск
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
