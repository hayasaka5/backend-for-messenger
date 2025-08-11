import jwt from 'jsonwebtoken';

const ACCESS_TOKEN_SECRET = 'your_access_token_secret';
const REFRESH_TOKEN_SECRET = 'your_refresh_token_secret';

export const generateAccessToken = (userId) => 
  jwt.sign({ id: userId }, ACCESS_TOKEN_SECRET, { expiresIn: '15m' });

export const generateRefreshToken = (userId) => 
  jwt.sign({ id: userId }, REFRESH_TOKEN_SECRET, { expiresIn: '7d' });

export const verifyAccessToken = (token) => 
  jwt.verify(token, ACCESS_TOKEN_SECRET);

export const verifyRefreshToken = (token) => 
  jwt.verify(token, REFRESH_TOKEN_SECRET);
