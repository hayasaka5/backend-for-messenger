import { verifyAccessToken, verifyRefreshToken, generateAccessToken, generateRefreshToken } from "../utils/jwtUtils.js";
import cookie from "cookie"; // Для парсинга куки

export const authenticateSocket = async (socket, next) => {
  try {
    // Парсим куки из WebSocket-запроса
    const cookies = cookie.parse(socket.request.headers.cookie || "");
    let token = cookies.accessToken;
    let refreshToken = cookies.refreshToken;

    console.log("Parsed Cookies:", cookies);

    if (!token && !refreshToken) {
      return next(new Error("Unauthorized: No tokens found"));
    }

    try {
      // Проверяем accessToken
      const payload = verifyAccessToken(token);
      socket.user = payload; // Сохраняем пользователя в сокете
      console.log("Authenticated WebSocket user:", socket.user);
      return next();
    } catch (error) {
      console.log("Access token expired, trying to refresh...");

      if (!refreshToken) {
        return next(new Error("Unauthorized: Refresh token missing"));
      }

      try {
        // Проверяем refreshToken
        const refreshPayload = verifyRefreshToken(refreshToken);
        
        // Генерируем новые токены
        const newAccessToken = generateAccessToken(refreshPayload.id);
        const newRefreshToken = generateRefreshToken(refreshPayload.id);

        // ❗ Важно: В WebSocket нет res.cookie(), так что клиент сам должен обновить токен.

        socket.user = refreshPayload; // Сохраняем пользователя в сокете
        console.log("Tokens refreshed successfully, user authenticated");
        return next();
      } catch (refreshError) {
        console.error("Refresh token invalid:", refreshError.message);
        return next(new Error("Unauthorized: Invalid refresh token"));
      }
    }
  } catch (error) {
    console.error("WebSocket authentication error:", error.message);
    return next(new Error("Unauthorized"));
  }
};
