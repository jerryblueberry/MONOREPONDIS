const mongoose = require('mongoose');
require('dotenv').config();
const CONNECTION = process.env.MONGO_URI;
let isConnected = false;

const connectDB = async () => {
    if (isConnected) {
      console.log('Using existing database connection');
      return;
    }
  
    try {
      const db = await mongoose.connect(CONNECTION, {
        maxPoolSize: 20,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });
      isConnected = db.connections[0].readyState;
      console.log('Connected to MongoDB');
    } catch (error) {
      console.error('Error connecting to MongoDB:', error);
      process.exit(1);
    }
  };
  
  module.exports = connectDB;
  