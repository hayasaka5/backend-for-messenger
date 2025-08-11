import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  name: { type: String, required: false }, 
  isGroup: { type: Boolean, default: false }, 
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], 
  lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' }
}, { timestamps: true }); // <-- Включает авто-обновление updatedAt и createdAt

export default mongoose.model('Chat', chatSchema);



