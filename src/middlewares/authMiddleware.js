import { verifyAccessToken, verifyRefreshToken, generateAccessToken, generateRefreshToken } from "../utils/jwtUtils.js";

export const authenticate = (req, res, next) => {
  try {
    console.log("Request Headers:", req.headers);
    
    const cookieHeader = req.headers.cookie;

    if (!cookieHeader) {
      return res.status(401).json({ message: "Куки отсутствуют" });
    }

    const cookies = Object.fromEntries(
      cookieHeader.split("; ").map(cookie => {
        const [key, value] = cookie.split("=");
        return [key, decodeURIComponent(value)];
      })
    );

    console.log("Parsed Cookies:", cookies);

    let token = cookies.accessToken;
    let refreshToken = cookies.refreshToken;

    if (!token && !refreshToken) {
      return res.status(401).json({ message: "Токены отсутствуют" });
    }

    try {
      // Пробуем верифицировать accessToken
      const payload = verifyAccessToken(token);
      req.user = payload;
      console.log("Authenticated user:", req.user);
      return next();
    } catch (error) {
      console.log("Access token expired, trying to refresh...");
      
      if (!refreshToken) {
        return res.status(401).json({ message: "Refresh token отсутствует" });
      }

      try {
        const refreshPayload = verifyRefreshToken(refreshToken);
        
        // Генерируем новые токены
        const newAccessToken = generateAccessToken(refreshPayload.id);
        const newRefreshToken = generateRefreshToken(refreshPayload.id); // Новый refreshToken

        // Обновляем куки с новыми токенами
        res.cookie("accessToken", newAccessToken, {
          httpOnly: true,
          secure: true,
          sameSite: "Strict",
          maxAge: 15 * 60 * 1000, // 15 минут
        });

        res.cookie("refreshToken", newRefreshToken, {
          httpOnly: true,
          secure: true,
          sameSite: "Strict",
          maxAge: 7 * 24 * 60 * 60 * 1000, // 7 дней
        });

        req.user = refreshPayload;
        console.log("Tokens refreshed successfully");
        return next();
      } catch (refreshError) {
        console.error("Refresh token invalid:", refreshError.message);
        return res.status(403).json({ message: "Invalid refresh token" });
      }
    }
  } catch (error) {
    console.error("Authentication error:", error.message);
    return res.status(403).json({ message: "Invalid authentication" });
  }
};
