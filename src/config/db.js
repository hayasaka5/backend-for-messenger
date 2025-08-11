import e from 'express';
import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    await mongoose.connect('link', {
    });
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1); // Завершение процесса при ошибке
  }
};

export default connectDB;
