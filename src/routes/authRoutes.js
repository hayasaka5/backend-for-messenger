import express from 'express';
import { registration, login, refreshToken, logout, getByEmail, createChat,sayHello, getByName, } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authMiddleware.js';
const router = express.Router();

router.post('/register', registration);
router.post('/login', login);
router.post('/refresh', refreshToken);
router.post('/logout', logout);
router.post('/getByEmail',getByEmail);
router.post('/sayHello', sayHello);
router.post('/getByName', getByName);
router.get('/checkAuth', authenticate, (req, res) => {
    res.status(200).json({ message: "Authenticated", user: req.user });
  });

router.post('/createChat', authenticate, createChat);
export default router;

