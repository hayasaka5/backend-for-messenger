import User from '../models/user.js';
import bcrypt from 'bcryptjs';
import Token from '../models/token.js';
import Chat_members from '../models/chatMember.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwtUtils.js';
import mongoose from 'mongoose';

/**
 * Сохранение или обновление Refresh-токена в БД
 */
async function saveRefreshToken(userId, refreshToken) {
  await Token.findOneAndUpdate(
    { userId },
    { token: refreshToken },
    { upsert: true, new: true }
  );
}

/**
 * Удаление Refresh-токена из БД
 */
async function removeRefreshToken(refreshToken) {
  await Token.deleteOne({ token: refreshToken });
}

/**
 * Установка токенов в куки
 */
function setAuthCookies(res, accessToken, refreshToken) {
  const cookieOptions = { httpOnly: true, secure: false, sameSite: 'Lax' };

  res.cookie('refreshToken', refreshToken, cookieOptions);
  res.cookie('accessToken', accessToken, cookieOptions);
}

/**
 * Регистрация пользователя
 */
// Функция для случайного выбора цвета
function getRandomColor() {
  const colors = ['blue', 'red', 'green', 'orange', 'purple'];
  const randomIndex = Math.floor(Math.random() * colors.length);
  return colors[randomIndex];
}

async function registration(req, res) {
  try {
    console.log('Registration request received:', req.body);

    const { name, email, password } = req.body;

    // Проверка существующего email
    const existingUser = await User.findOne({ email }).catch(dbErr => {
      console.error('Database error while checking existing email:', dbErr);
      throw dbErr;
    });

    if (existingUser) {
      console.warn(`Registration attempt with existing email: ${email}`);
      return res.status(400).json({ message: "Email is already in use" });
    }

    // Валидация имени
    if (name.length < 3) {
      console.warn(`Name too short: "${name}"`);
      return res.status(400).json({ message: "Name must be at least 3 characters long" });
    }

    // Валидация пароля
    if (password.length < 6) {
      console.warn(`Password too short for email: ${email}`);
      return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }

    // Генерация случайного цвета для colorProfile
    const colorProfile = getRandomColor();

    // Хеширование пароля
    const hashedPassword = await bcrypt.hash(password, 10).catch(hashErr => {
      console.error('Error hashing password:', hashErr);
      throw hashErr;
    });

    // Создание пользователя
    const newUser = await new User({
      name,
      email,
      password: hashedPassword,
      colorProfile
    }).save().catch(dbErr => {
      console.error('Database error while saving new user:', dbErr);
      throw dbErr;
    });

    // Генерация токенов
    const accessToken = generateAccessToken(newUser._id);
    const refreshToken = generateRefreshToken(newUser._id);

    // Сохранение refresh токена
    await saveRefreshToken(newUser._id, refreshToken).catch(dbErr => {
      console.error('Database error while saving refresh token:', dbErr);
      throw dbErr;
    });

    // Установка cookies
    setAuthCookies(res, accessToken, refreshToken);

    console.log(`User registered successfully: ${email}`);
    res.status(201).json({ message: "User created successfully", accessToken });

  } catch (e) {
    console.error('Unexpected error during registration:', e);
    res.status(500).json({ message: "Error creating user", error: e.message });
  }
}



/**
 * Логин пользователя
 */
async function login(req, res) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const accessToken = generateAccessToken(user._id);
    const refreshToken = generateRefreshToken(user._id);
    await saveRefreshToken(user._id, refreshToken);
    setAuthCookies(res, accessToken, refreshToken);

    res.status(200).json({ accessToken });
  } catch (e) {
    res.status(500).json({ message: "Error during login", error: e.message });
  }
}

/**
 * Обновление Access-токена
 */
async function refreshToken(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (!refreshToken) return res.status(401).json({ message: "Refresh token not provided" });

    const tokenRecord = await Token.findOne({ token: refreshToken });
    if (!tokenRecord) return res.status(403).json({ message: "Invalid refresh token" });

    const payload = verifyRefreshToken(refreshToken);
    const newAccessToken = generateAccessToken(payload.id);

    res.status(200).json({ accessToken: newAccessToken });
  } catch (e) {
    res.status(403).json({ message: "Invalid or expired refresh token" });
  }
}

/**
 * Выход из системы
 */
async function logout(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (refreshToken) await removeRefreshToken(refreshToken);

    res.clearCookie('refreshToken');
    res.clearCookie('accessToken');
    res.status(200).json({ message: "Logged out successfully" });
  } catch (e) {
    res.status(500).json({ message: "Error during logout", error: e.message });
  }
}

/**
 * Получение пользователя по email
 */
async function getByEmail(req, res) {
  try {
    const user = await User.findOne({ email: req.body.email }).select('id name colorProfile');
    if (!user) return res.status(404).json({ message: "User not found" });

    res.status(200).json(user);
  } catch (e) {
    res.status(500).json({ message: "Error retrieving user", error: e.message });
  }
}
async function getByName(req, res) {
 
  try {
    
    const searchQuery = req.body.name;
    console.log(`get by name запрос ${req.body.name}`);
    if (!searchQuery) {
      return res.status(400).json({ message: "Search query is required" });
    }

    const users = await User.find({
      name: { $regex: searchQuery, $options: "i" } // Поиск по части имени (независимо от регистра)
    }).limit(10).select('id name colorProfile'); // Ограничиваем количество результатов

    if (users.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json(users);
  } catch (e) {
    res.status(500).json({ message: "Error retrieving users", error: e.message });
  }
}


/**
 * Создание чата
 */
async function createChat(req, res) {
  try {
    const memberIds = (Array.isArray(req.body.id) ? req.body.id : [req.body.id])
      .map((userId) => new mongoose.Types.ObjectId(userId));

    const chat = await new Chat({ isGroup: false }).save();
    await new Chat_members({ chatId: chat._id, members: memberIds }).save();

    res.status(201).json({ chatId: chat._id });
  } catch (e) {
    res.status(500).json({ message: "Не удалось создать чат", error: e.message });
  }
}

/**
 * Простая тестовая функция
 */
async function sayHello(req, res) {
  res.status(200).json({ message: "Hello, world!" });
}

export { registration, getByEmail, login, logout, refreshToken, createChat, sayHello, getByName };
