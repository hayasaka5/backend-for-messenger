import { Server } from "socket.io";
import mongoose from 'mongoose';
import { authenticateSocket } from "../middlewares/authSocketMiddleware.js";
import Chat from "../models/chat.js";
import Message from '../models/message.js'
import User from '../models/user.js'
import { get } from "http";
import bcrypt from 'bcryptjs';
function getMessages(chatId) {
  return Message.find({ chatId }).populate("sender", "name");
}
async function getUserById(userId) {
  return await User.findById(userId).select("name colorProfile");
}
async function updateChatsForParticipants(io, chatParticipants, userSockets, getChats) {
  for (const participantId of chatParticipants) {
    const participantIdStr = participantId.toString();
    console.log(`Обновляем чаты для: ${participantIdStr}, сокеты:`, userSockets.get(participantIdStr));

    const sockets = userSockets.get(participantIdStr);
    if (!sockets) continue;

    for (const socketId of sockets) {
      await getChats(io.to(socketId), participantIdStr);
    }
  }
}
async function handleError(socket, event, error) {
  console.error(error); // Логируем ошибку на сервере
  socket.emit(event, { message: error.message || "An error occurred" });
}
async function verifyPassword(userId, password) {
  const user = await User.findById(userId);
  if (!user) throw new Error("User not found");
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) throw new Error("Incorrect password");
  return user;
}

async function sendMessagesToActiveUsers(io, chatId, messages, chatParticipants, userSockets, userCurrentChats) {
  for (const participantId of chatParticipants) {
    const participantIdStr = participantId.toString();

    if (userCurrentChats.get(participantIdStr) === chatId) {
      userSockets.get(participantIdStr)?.forEach(socketId => {
        io.to(socketId).emit("chat_messages", { chatId, messages });
      });
    }
  }
}
export async function getUserId(socket) {
  return socket.user ? socket.user.id : null;
}
async function getChats (socket, newChatId) {
    let userId;
    if(newChatId){
    userId=newChatId
    }else{
    userId = socket.user.id; // ID текущего пользователя (получаем из middleware аутентификации)
    }
    try {
        // Находим все чаты, в которых участвует пользователь
        const chats = await Chat.find({ participants: userId })
          .populate({
            path: "participants",
            select: "name colorProfile", // Загружаем только имя и цвет профиля
          })
          .populate({
            path: "lastMessage",
            select: "text sender createdAt", // Подгружаем последнее сообщение
            populate: { path: "sender", select: "name" }, // Добавляем имя отправителя
          })
          .sort({ updatedAt: -1 }) // Сортируем по последней активности чата
          .exec();
  
        // Формируем корректное название чата
        const chatsWithNames = chats.map((chat) => {
          let chatName = chat.name; // Если это групповой чат, используем его имя
          let colorProfile
          if (!chat.isGroup) {
            // Если это личный чат, находим второго участника
            const otherUser = chat.participants.find(
              (user) => user._id.toString() !== userId
            );
            chatName = otherUser ? otherUser.name : "Неизвестный пользователь";
            colorProfile = otherUser ? otherUser.colorProfile : "Неизвестный пользователь";
          }
  
          return {
            _id: chat._id,
            name: chatName,
            isGroup: chat.isGroup,
            participants: chat.participants,
            lastMessage: chat.lastMessage,
            updatedAt: chat.updatedAt,
            colorProfile: colorProfile,
          };
        });
  
        // Отправляем чаты только пользователю, который запросил
        socket.emit("chats_received", chatsWithNames);
      } catch (error) {
        console.error("Ошибка при загрузке чатов:", error);
        socket.emit("chats_error", { message: "Ошибка при загрузке чатов" });
      }
}
const setupWebSocket = (io) => {
  io.use(authenticateSocket); // 🔥 Используем middleware для аутентификации
  const userSockets = new Map();
    const userCurrentChats = new Map();
  io.on("connection", (socket) => {
    
    console.log(`✅ WebSocket подключен: ${socket.user.id}`);

    socket.emit("connected", { userId: socket.user.id });
    socket.emit("message", { text: `Welcome, ${socket.user.name}!` });
    if (!mongoose.Types.ObjectId.isValid(socket.user.id)) {
        console.error(`❌ Недействительный userId: ${socket.user.id}`);
        return;
    }
    
    const userId = socket.user.id.toString(); // Всегда работаем со строками в userSockets
    
    
    if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
    }
    userSockets.get(userId).add(socket.id);
    // Обработчик для создания чата
    socket.on("get_current_user", async () => {
      try {
        const user = await getUserById(socket.user.id); // id уже в socket после аутентификации
        if (!user) {
          return socket.emit("user_not_found", { message: "Пользователь не найден" });
        }
    
        socket.emit("current_user", {
          id: user._id,
          name: user.name,
          colorProfile: user.colorProfile,
        });
      } catch (error) {
        console.error("Ошибка при получении текущего пользователя:", error);
        socket.emit("user_error", { message: "Ошибка при получении информации о пользователе" });
      }
    });
    
    socket.on("create_chat", async (chatData) => {
      try {
        const { name, isGroup = false, userID } = chatData;
    
        const members = [socket.user.id, userID].map(id => new mongoose.Types.ObjectId(String(id)));
        const chat = new Chat({ name, isGroup, participants: members });
        await chat.save();
    
        socket.emit("chat_created", { message: "Chat created successfully", chat });
    
        // 🔄 Обновляем чаты у всех участников
        await updateChatsForParticipants(io, chat.participants, userSockets, getChats);
    
        console.log(`Chat created with ID: ${chat._id}`);
      } catch (error) {
        console.error("Error creating chat:", error);
        socket.emit("error", { message: "Error creating chat" });
      }
    });
    
    socket.on("set_current_chat", (chatId) => {
        userCurrentChats.set(socket.user.id, chatId);
        console.log(`🔄 Пользователь ${socket.user.id} переключился на чат ${chatId}`);
    });
  socket.on("get_chats", async () => {
    getChats(socket);
  });
  

    
  socket.on('find_chat', async (data) => {
    try {
      console.log('Полученные данные:', data);
  
      const id1 = socket.user.id; // ID текущего пользователя
      const id2 = data.id2; // Извлекаем ID второго пользователя
  
      // Проверяем, что id1 и id2 корректные строки
      if (typeof id2 !== 'string' || !mongoose.Types.ObjectId.isValid(id1) || !mongoose.Types.ObjectId.isValid(id2)) {
        throw new Error('Invalid user ID format');
      }
  
      const objectId1 = new mongoose.Types.ObjectId(id1);
      const objectId2 = new mongoose.Types.ObjectId(id2);
  
      console.log('Ищем чат для пользователей:', objectId1, objectId2);
  
      // Поиск чата, где участвуют оба пользователя
      const chatMembers = await Chat.findOne({
        participants: { $all: [objectId1, objectId2] }
      })
      .populate({
        path: 'participants',
        select: 'name colorProfile',
      })
      .populate({
        path: 'lastMessage',
        populate: {
          path: 'sender',
          select: 'name',
        }
      });
      
  
      if (!chatMembers) {
        console.log('Чат не найден');
        socket.emit('chat_not_found', { message: 'Чат не найден' });
        return;
      }else{
        loadChatMessages(socket,chatMembers._id)
      }
      const messages = await getMessages(chatMembers._id);
      socket.emit('chat_found', { chat: chatMembers.chatId, messages });
      console.log('Найденный чат:', chatMembers);
    } catch (error) {
      console.error('Ошибка при поиске чата:', error.message);
      socket.emit('chat_error', { error: error.message });
    }
  });
  socket.on("change_profile_picture_color", async ( color ) => {
  try {
    // Простейшая валидация цвета — hex-код или имя (можно заменить на строгий список разрешённых)
    const validColor = /^#[0-9A-F]{6}$/i.test(color) || typeof color === "string";

    if (!color || !validColor) {
      console.error("Недопустимый цвет профиля:", color);
      return socket.emit("color_change_error", { message: "Недопустимый цвет профиля." });
    }

    const user = await User.findById(socket.user.id);
    if (!user) {
      console.error("Пользователь не найден:", socket.user.id);
      return socket.emit("color_change_error", { message: "Пользователь не найден." });
    }

    user.colorProfile = color;
    await user.save();

    socket.emit("color_changed", { color });

    // 🔄 Обновляем список чатов у всех участников
    const userChats = await Chat.find({ participants: user._id });
    const participants = new Set();
    userChats.forEach(chat => {
      chat.participants.forEach(p => participants.add(p.toString()));
    });
    await updateChatsForParticipants(io, participants, userSockets, getChats);

    console.log(`🎨 Цвет профиля пользователя ${user.name} изменён на ${color}`);
  } catch (error) {
    handleError(socket, "color_change_error", error);
  }
});

  socket.on("create_chat_with_message", async ({ receiverId, message }) => {
    try {
        const senderId = socket.user.id;
        console.log('Создание чата с сообщением:', senderId, receiverId, message);

        // Преобразуем идентификаторы в ObjectId
        const senderObjectId = new mongoose.Types.ObjectId(senderId);
        const receiverObjectId = new mongoose.Types.ObjectId(receiverId);

        // Проверяем, существует ли чат
        let chat = await Chat.findOne({
            participants: { $all: [senderObjectId, receiverObjectId] }
        });

        if (!chat) {
            // Создаем новый чат
            chat = new Chat({
                name: "",
                isGroup: false,
                participants: [senderObjectId, receiverObjectId]
            });

            await chat.save();
        }

        // Создаем сообщение
        const newMessage = new Message({
            chatId: chat._id,
            sender: senderObjectId,
            text: message,
            createdAt: new Date(),
        });

        await newMessage.save();

        // Обновляем `lastMessage`
        chat.lastMessage = newMessage._id;
        await chat.save();
        updateChatsForParticipants(io, chat.participants, userSockets, getChats);
        loadChatMessages(socket,chat._id)
        // Отправляем чаты пользователям
        io.to(senderId).emit("chat_found", { chat });
        io.to(receiverId).emit("chat_found", { chat });

        console.log(`Чат создан или найден: ${chat._id}, сообщение отправлено.`);
    } catch (error) {
        console.error("Ошибка при создании чата:", error);
        socket.emit("error", { message: "Ошибка создания чата" });
    }
});
const loadChatMessages = async (socket, chatId) => {
  try {
    const userId = socket.user.id; // Получаем ID пользователя из сокета

    // Загружаем сообщения для чата, проверяя наличие пользователя
    const messages = await getMessages(chatId, userId);

    // Отправляем сообщения обратно клиенту
    socket.emit("chat_messages", { chatId, messages });

    console.log(`Messages loaded for chat ${chatId} and sent to user ${userId}`);
  } catch (error) {
    console.error("Error loading chat messages:", error.message);
    socket.emit("chat_error", { message: error.message });
  }
};

socket.on("change_password", async ({ oldPassword, newPassword }) => {
  try {
    // Валидация данных
    if (!oldPassword || !newPassword || newPassword.length < 6) {
      return socket.emit("password_change_error", { message: "Please provide both old password and a new one with at least 6 characters." });
    }

    // Проверка текущего пароля
    const user = await verifyPassword(userId, oldPassword); // предполагаем, что verifyPassword возвращает user или кидает ошибку
    if (!user) {
      return socket.emit("password_change_error", { message: "Incorrect current password." });
    }

    // Хеширование нового пароля и сохранение
    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    
    socket.emit("password_changed", { message: "Password successfully changed." });
  } catch (error) {
    handleError(socket, "password_change_error", error); // Логируем и передаем ошибку
  }
});

socket.on("change_email", async ({ password, newEmail }) => {
  try {
    // Валидация данных
    if (!password || !newEmail) {
      return socket.emit("email_change_error", { message: "Password and new email are required." });
    }

    // Проверка текущего пароля
    const user = await verifyPassword(userId, password); // предполагаем, что verifyPassword возвращает user или кидает ошибку
    if (!user) {
      return socket.emit("email_change_error", { message: "Incorrect password." });
    }

    // Проверка формата email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      return socket.emit("email_change_error", { message: "Invalid email format." });
    }

    // Проверка на наличие уже используемого email
    const existingUser = await User.findOne({ email: newEmail });
    if (existingUser && existingUser._id.toString() !== userId) {
      return socket.emit("email_change_error", { message: "Email is already in use." });
    }

    // Обновление email
    user.email = newEmail;
    await user.save();

    socket.emit("email_changed", { message: "Email successfully changed." });
  } catch (error) {
    handleError(socket, "email_change_error", error); // Логируем и передаем ошибку
  }
});


// Используем функцию в обработчике события
socket.on("load_chat", (chatId) => loadChatMessages(socket, chatId));
    // Обработчик для отправки сообщения в чат
    socket.on("send_message", async ({ chatId, message }) => {
      try {
        const chat = await Chat.findOne({ _id: chatId, participants: userId });
        if (!chat) return socket.emit("error", { message: "Чат не найден или доступ запрещен" });
    
        const newMessage = new Message({
          chatId,
          sender: userId,
          text: message,
          createdAt: new Date(),
        });
        await newMessage.save();
    
        chat.lastMessage = newMessage._id;
        await chat.save();
    
        const messages = await getMessages(chatId);
    
        // 📨 Отправляем новые сообщения, если чат активен у участника
        await sendMessagesToActiveUsers(io, chatId, messages, chat.participants, userSockets, userCurrentChats);
    
        // 🔄 Обновляем список чатов
        await updateChatsForParticipants(io, chat.participants, userSockets, getChats);
    
        console.log(`✅ Сообщение отправлено в чат ${chatId}`);
      } catch (error) {
        console.error("❌ Ошибка при отправке сообщения:", error);
        socket.emit("error", { message: "Ошибка при отправке сообщения" });
      }
    });
    

    socket.on("disconnect", () => {
      console.log(`❌ WebSocket отключен: ${socket.id}`);

      if (userSockets.has(userId)) {
          const sockets = userSockets.get(userId);
          sockets.delete(socket.id);
          
          if (sockets.size === 0) {
              userSockets.delete(userId);
          }
      }

      console.log(`User ${userId} disconnected, remaining sockets:`, userSockets.get(userId) || "None");
  });
  });
}


export default setupWebSocket;
