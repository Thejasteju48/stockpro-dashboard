const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIO(server);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Supported stocks with realistic base prices
const SUPPORTED_STOCKS = {
  'GOOG': { name: 'Alphabet Inc.', basePrice: 140.50, volatility: 0.02 },
  'TSLA': { name: 'Tesla Inc.', basePrice: 245.30, volatility: 0.035 },
  'AMZN': { name: 'Amazon.com Inc.', basePrice: 178.20, volatility: 0.025 },
  'META': { name: 'Meta Platforms Inc.', basePrice: 485.60, volatility: 0.03 },
  'NVDA': { name: 'NVIDIA Corporation', basePrice: 495.80, volatility: 0.04 }
};

// Store current prices and historical data
let currentPrices = {};
let priceHistory = {};

// Initialize prices with unique algorithm using market cycles
function initializePrices() {
  Object.keys(SUPPORTED_STOCKS).forEach(ticker => {
    currentPrices[ticker] = SUPPORTED_STOCKS[ticker].basePrice;
    priceHistory[ticker] = [];
  });
}

// Unique Price Generation Algorithm:
// Uses Geometric Brownian Motion with market sentiment waves
// Combines multiple factors for realistic price movement:
// 1. Random walk component (micro-movements)
// 2. Sinusoidal wave for market cycles (macro-trends)
// 3. Volatility clustering (high volatility periods)
// 4. Mean reversion tendency (prices drift back to base)
let timeStep = 0;
let marketSentiment = 0.5; // 0-1 scale

function generateNextPrice(ticker) {
  const stock = SUPPORTED_STOCKS[ticker];
  const currentPrice = currentPrices[ticker];
  
  timeStep++;
  
  // 1. Market sentiment wave (changes every ~30 seconds)
  marketSentiment = 0.5 + 0.3 * Math.sin(timeStep / 30);
  
  // 2. Random walk component (Brownian motion)
  const randomShock = (Math.random() - 0.5) * 2; // -1 to 1
  
  // 3. Volatility clustering (occasional high volatility bursts)
  const volatilityMultiplier = Math.random() < 0.05 ? 2.5 : 1;
  
  // 4. Mean reversion force (pulls price back to base)
  const deviation = (currentPrice - stock.basePrice) / stock.basePrice;
  const meanReversionForce = -deviation * 0.1;
  
  // 5. Market sentiment influence
  const sentimentForce = (marketSentiment - 0.5) * 0.5;
  
  // Combine all forces
  const totalForce = randomShock * stock.volatility * volatilityMultiplier + 
                     meanReversionForce + 
                     sentimentForce;
  
  // Calculate new price using percentage change
  const percentageChange = totalForce;
  const newPrice = currentPrice * (1 + percentageChange);
  
  // Add some momentum (price tends to continue in same direction)
  const momentum = priceHistory[ticker].length > 0 ? 
    (currentPrice - priceHistory[ticker][priceHistory[ticker].length - 1]) * 0.1 : 0;
  
  const finalPrice = Math.max(newPrice + momentum, stock.basePrice * 0.5); // Floor at 50% of base
  
  // Update history (keep last 100 prices)
  priceHistory[ticker].push(currentPrice);
  if (priceHistory[ticker].length > 100) {
    priceHistory[ticker].shift();
  }
  
  return finalPrice;
}

// Store connected users and their subscriptions
const users = new Map(); // socketId -> { email, subscriptions: Set }

// WebSocket connection handling
io.on('connection', (socket) => {
  console.log(`New client connected: ${socket.id}`);
  
  // Handle user login
  socket.on('login', (email) => {
    users.set(socket.id, {
      email: email,
      subscriptions: new Set()
    });
    
    console.log(`User logged in: ${email}`);
    
    // Send current prices and stock info
    socket.emit('stockInfo', SUPPORTED_STOCKS);
    socket.emit('priceUpdate', currentPrices);
  });
  
  // Handle stock subscription
  socket.on('subscribe', (ticker) => {
    if (!users.has(socket.id)) {
      socket.emit('error', 'Please login first');
      return;
    }
    
    if (!SUPPORTED_STOCKS[ticker]) {
      socket.emit('error', 'Invalid stock ticker');
      return;
    }
    
    const user = users.get(socket.id);
    user.subscriptions.add(ticker);
    
    console.log(`${user.email} subscribed to ${ticker}`);
    
    // Send current price immediately
    socket.emit('priceUpdate', { [ticker]: currentPrices[ticker] });
    socket.emit('subscribed', ticker);
  });
  
  // Handle stock unsubscription
  socket.on('unsubscribe', (ticker) => {
    if (!users.has(socket.id)) return;
    
    const user = users.get(socket.id);
    user.subscriptions.delete(ticker);
    
    console.log(`${user.email} unsubscribed from ${ticker}`);
    socket.emit('unsubscribed', ticker);
  });
  
  // Handle disconnection
  socket.on('disconnect', () => {
    if (users.has(socket.id)) {
      const user = users.get(socket.id);
      console.log(`User disconnected: ${user.email}`);
      users.delete(socket.id);
    }
  });
});

// Price update loop - runs every second
function updatePrices() {
  Object.keys(SUPPORTED_STOCKS).forEach(ticker => {
    currentPrices[ticker] = generateNextPrice(ticker);
  });
  
  // Send updates only to subscribed users (efficient)
  users.forEach((user, socketId) => {
    if (user.subscriptions.size > 0) {
      const updates = {};
      user.subscriptions.forEach(ticker => {
        updates[ticker] = currentPrices[ticker];
      });
      
      io.to(socketId).emit('priceUpdate', updates);
    }
  });
}

// Initialize and start the price update loop
initializePrices();
setInterval(updatePrices, 1000); // Update every second

// Start server
server.listen(PORT, () => {
  console.log(`\n🚀 Stock Broker Dashboard Server Running`);
  console.log(`📊 Server: http://localhost:${PORT}`);
  console.log(`💹 Tracking ${Object.keys(SUPPORTED_STOCKS).length} stocks with real-time updates\n`);
});
