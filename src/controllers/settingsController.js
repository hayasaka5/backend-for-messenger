import express from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import { getUserId } from '../utils/getUserId.js'; // или '../utils/authUtils.js'
import User from '../models/user.js';
import PasswordResetCode from '../models/PasswordResetCode.js';
import { sendResetEmail } from '../utils/SendResetEmail.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
const router = express.Router();

// Настройка Cloudinary
cloudinary.config({
  cloud_name: "dzit4obot",
  api_key: "385957253674464",
  api_secret: "_oxnpTbK06Om9nPlUhbOLlZRf_8",
});

// Настройка хранения файлов
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'profile_pictures',
    allowed_formats: ['jpg', 'jpeg', 'png'],
    transformation: [{ width: 300, height: 300, crop: 'fill' }],
  },
});

const upload = multer({ storage });

/**
 * @route POST /api/users/profile-picture
 * @desc Upload and update user profile picture
 */
router.post('/profile-picture', upload.single('image'), async (req, res) => {
  const timestamp = new Date().toISOString();

  try {
    const userId = await getUserId(req);
    console.log(`[${timestamp}] User ID: ${userId}`);
    if (!userId) {
      console.warn(`[${timestamp}] Unauthorized access attempt to /profile-picture`);
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const imageUrl = req.file?.path;
    if (!imageUrl) {
      console.warn(`[${timestamp}] No file uploaded by user ${userId}`);
      return res.status(400).json({ message: 'No image uploaded' });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { colorProfile: imageUrl },
      { new: true }
    );

    if (!user) {
      console.warn(`[${timestamp}] User not found (ID: ${userId})`);
      return res.status(404).json({ message: 'User not found' });
    }

    console.log(`[${timestamp}] Profile picture updated for user ${userId}`);
    res.status(200).json({ message: 'Profile picture updated', user });

  } catch (error) {
    console.error(`[${timestamp}] Error in /profile-picture for user ${req?.user?.id || 'unknown'}:`, error);

    if (error instanceof multer.MulterError) {
      return res.status(400).json({ message: 'Upload error', details: error.message });
    }

    res.status(500).json({ message: 'Internal server error' });
  }
});
router.post('/request-reset', async (req, res) => {
  const { email } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' });

    const code = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 минут

    await PasswordResetCode.findOneAndUpdate(
      { userId: user._id },
      { code, expiresAt },
      { upsert: true, new: true }
    );

    await sendResetEmail(email, code);

    res.status(200).json({ message: 'Код для сброса отправлен на email' });
  } catch (e) {
    res.status(500).json({ message: 'Ошибка при запросе сброса пароля', error: e.message });
  }
});

/**
 * @route POST /api/users/reset-password
 * @desc Reset password using verification code
 * @body { email, code, newPassword }
 */
router.post('/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body;

  // Логирование входных данных
  console.log("Запрос на сброс пароля:", { email, code, newPassword });

  if (!email || !code || !newPassword) {
    console.error('Ошибка: отсутствуют обязательные параметры (email, code, newPassword)');
    return res.status(400).json({ message: 'Email, code и новый пароль обязательны' });
  }

  try {
    // Поиск пользователя
    console.log(`Ищем пользователя с email: ${email}`);
    const user = await User.findOne({ email });

    if (!user) {
      console.error(`Пользователь с email ${email} не найден`);
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    // Поиск записи сброса пароля
    console.log(`Ищем запись сброса пароля для пользователя с ID ${user._id}`);
    const resetRecord = await PasswordResetCode.findOne({ userId: user._id });

    if (!resetRecord) {
      console.error(`Запись сброса пароля для пользователя с ID ${user._id} не найдена`);
      return res.status(400).json({ message: 'Неверный или просроченный код' });
    }

    if (resetRecord.code !== code) {
      console.error(`Неверный код для пользователя с ID ${user._id}`);
      return res.status(400).json({ message: 'Неверный или просроченный код' });
    }

    if (resetRecord.expiresAt < new Date()) {
      console.error(`Код для сброса пароля для пользователя с ID ${user._id} просрочен`);
      return res.status(400).json({ message: 'Неверный или просроченный код' });
    }

    // Хэширование нового пароля
    console.log(`Хэшируем новый пароль для пользователя с ID ${user._id}`);
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;

    // Сохранение нового пароля
    console.log(`Обновляем пароль для пользователя с ID ${user._id}`);
    await user.save();

    // Удаление записи сброса пароля
    console.log(`Удаляем запись сброса пароля для пользователя с ID ${user._id}`);
    await PasswordResetCode.deleteOne({ _id: resetRecord._id });

    res.status(200).json({ message: 'Пароль успешно обновлён' });
  } catch (e) {
    // Логирование ошибки
    console.error('Ошибка при сбросе пароля:', e);

    // Ответ клиенту с ошибкой
    res.status(500).json({ message: 'Ошибка при сбросе пароля', error: e.message });
  }
});

export default router;
