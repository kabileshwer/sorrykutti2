const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Database connection state
let isMongoConnected = false;

// Connect to MongoDB
const mongoURI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/project_sorry';
mongoose.connect(mongoURI)
  .then(() => {
    console.log('Successfully connected to MongoDB.');
    isMongoConnected = true;
  })
  .catch((err) => {
    console.warn('MongoDB connection failed. Falling back to local JSON storage database.');
    console.warn(`Reason: ${err.message}`);
    isMongoConnected = false;
  });

// Define Mongoose Schema & Model
const responseSchema = new mongoose.Schema({
  name: { type: String, default: 'Lover' },
  message: { type: String, required: true },
  decision: { type: String, required: true }, // 'yes' or 'no'
  timestamp: { type: Date, default: Date.now }
});

const Response = mongoose.model('Response', responseSchema);

// Fallback JSON DB path
const JSON_DB_PATH = path.join(__dirname, 'responses.json');

// Helper to read local JSON database
const readJsonDb = () => {
  if (!fs.existsSync(JSON_DB_PATH)) {
    return [];
  }
  try {
    const data = fs.readFileSync(JSON_DB_PATH, 'utf8');
    return JSON.parse(data || '[]');
  } catch (error) {
    console.error('Error reading local database file:', error);
    return [];
  }
};

// Helper to write local JSON database
const writeJsonDb = (data) => {
  try {
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing local database file:', error);
  }
};

// --- API ROUTES ---

// Health & Status check
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    database: isMongoConnected ? 'MongoDB' : 'Fallback JSON File',
    timestamp: new Date()
  });
});

// Save a response
app.post('/api/responses', async (req, res) => {
  const { name, message, decision } = req.body;

  if (!message || !decision) {
    return res.status(400).json({ error: 'Message and decision fields are required.' });
  }

  const responseData = {
    name: name || 'Lover',
    message,
    decision,
    timestamp: new Date()
  };

  try {
    if (isMongoConnected) {
      const newResponse = new Response(responseData);
      await newResponse.save();
      return res.status(201).json({
        success: true,
        source: 'mongodb',
        data: newResponse
      });
    } else {
      const responses = readJsonDb();
      responses.push(responseData);
      writeJsonDb(responses);
      return res.status(201).json({
        success: true,
        source: 'local_json',
        data: responseData
      });
    }
  } catch (error) {
    console.error('Error saving response:', error);
    res.status(500).json({ error: 'Internal server error while saving response.' });
  }
});

// Get all responses
app.get('/api/responses', async (req, res) => {
  try {
    if (isMongoConnected) {
      const responses = await Response.find().sort({ timestamp: -1 });
      return res.json(responses);
    } else {
      const responses = readJsonDb();
      // Sort responses by timestamp descending
      responses.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      return res.json(responses);
    }
  } catch (error) {
    console.error('Error fetching responses:', error);
    res.status(500).json({ error: 'Internal server error while fetching responses.' });
  }
});

// Start Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
