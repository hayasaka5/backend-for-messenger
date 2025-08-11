// ws.js или utils/authUtils.js
import { verifyAccessToken, verifyRefreshToken } from './jwtUtils.js';

/**
 * Получает ID пользователя из accessToken в cookies
 * @param {Object} req - Express Request
 * @returns {string|null} userId
 */
export const getUserId = (req) => {
  try {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) return null;

    const cookies = Object.fromEntries(
      cookieHeader.split('; ').map(cookie => {
        const [key, value] = cookie.split('=');
        return [key, decodeURIComponent(value)];
      })
    );

    const accessToken = cookies.accessToken;
    const refreshToken = cookies.refreshToken;

    if (!accessToken && !refreshToken) return null;

    try {
      const payload = verifyAccessToken(accessToken);
      return payload.id;
    } catch {
      if (!refreshToken) return null;
      const refreshPayload = verifyRefreshToken(refreshToken);
      return refreshPayload.id;
    }
  } catch (err) {
    console.error('Error extracting user ID from cookies:', err.message);
    return null;
  }
};
