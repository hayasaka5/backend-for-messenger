import mongoose from 'mongoose';

const chatMemberSchema = new mongoose.Schema({
  chatId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Chat' },
  members: [{ type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' }] 
});

export default mongoose.model('ChatMember', chatMemberSchema);
