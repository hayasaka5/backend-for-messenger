import mongoose from "mongoose";

// Описание схемы пользователя
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique:true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  colorProfile : {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  contacts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  chats: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Chat' }],
});

// Создание модели на основе схемы
const User = mongoose.model('User', userSchema);

// Экспорт модели с использованием ES6
export default User;
