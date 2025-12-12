// Initialize Socket.IO connection
const socket = io();

// State management
let currentUser = null;
let subscribedStocks = new Set();
let stocksData = {};
let previousPrices = {};

// Stock icons mapping
const STOCK_ICONS = {
  'GOOG': '🔍',
  'TSLA': '⚡',
  'AMZN': '📦',
  'META': '👥',
  'NVDA': '🎮'
};

// DOM elements
const loginScreen = document.getElementById('loginScreen');
const dashboardScreen = document.getElementById('dashboardScreen');
const loginForm = document.getElementById('loginForm');
const emailInput = document.getElementById('email');
const userEmailSpan = document.getElementById('userEmail');
const logoutBtn = document.getElementById('logoutBtn');
const availableStocksDiv = document.getElementById('availableStocks');
const subscribedStocksDiv = document.getElementById('subscribedStocks');
const subscribedCountSpan = document.getElementById('subscribedCount');
const notificationsDiv = document.getElementById('notifications');

// Event Listeners
loginForm.addEventListener('submit', handleLogin);
logoutBtn.addEventListener('click', handleLogout);

// Socket event handlers
socket.on('stockInfo', handleStockInfo);
socket.on('priceUpdate', handlePriceUpdate);
socket.on('subscribed', handleSubscribed);
socket.on('unsubscribed', handleUnsubscribed);
socket.on('error', handleError);

// Handle login
function handleLogin(e) {
  e.preventDefault();
  const email = emailInput.value.trim();
  
  if (email && isValidEmail(email)) {
    currentUser = email;
    socket.emit('login', email);
    
    // Switch to dashboard
    loginScreen.classList.remove('active');
    dashboardScreen.classList.add('active');
    userEmailSpan.textContent = email;
    
    showNotification('Welcome! Connected to live market data', 'success');
  } else {
    showNotification('Please enter a valid email address', 'error');
  }
}

// Handle logout
function handleLogout() {
  currentUser = null;
  subscribedStocks.clear();
  previousPrices = {};
  
  dashboardScreen.classList.remove('active');
  loginScreen.classList.add('active');
  
  emailInput.value = '';
  availableStocksDiv.innerHTML = '';
  subscribedStocksDiv.innerHTML = '<div class="empty-state"><div class="empty-icon">📊</div><h3>No stocks in your portfolio</h3><p>Subscribe to stocks above to start tracking prices in real-time</p></div>';
  
  socket.disconnect();
  setTimeout(() => socket.connect(), 100);
  
  showNotification('Logged out successfully', 'info');
}

// Handle stock info from server
function handleStockInfo(stocks) {
  stocksData = stocks;
  renderAvailableStocks();
}

// Handle price updates
function handlePriceUpdate(prices) {
  Object.keys(prices).forEach(ticker => {
    const newPrice = prices[ticker];
    const oldPrice = previousPrices[ticker];
    
    // Update price in available stocks
    const priceElement = document.querySelector(`[data-ticker="${ticker}"] .stock-price`);
    if (priceElement) {
      priceElement.textContent = `$${newPrice.toFixed(2)}`;
    }
    
    // Update price in portfolio
    if (subscribedStocks.has(ticker)) {
      updatePortfolioCard(ticker, newPrice, oldPrice);
    }
    
    previousPrices[ticker] = newPrice;
  });
}

// Handle subscription confirmation
function handleSubscribed(ticker) {
  subscribedStocks.add(ticker);
  updateSubscribedCount();
  renderPortfolio();
  
  const stockName = stocksData[ticker]?.name || ticker;
  showNotification(`Subscribed to ${stockName}`, 'success');
  
  // Update button state
  updateStockCardButtons(ticker, true);
}

// Handle unsubscription confirmation
function handleUnsubscribed(ticker) {
  subscribedStocks.delete(ticker);
  updateSubscribedCount();
  renderPortfolio();
  
  const stockName = stocksData[ticker]?.name || ticker;
  showNotification(`Unsubscribed from ${stockName}`, 'info');
  
  // Update button state
  updateStockCardButtons(ticker, false);
}

// Handle errors
function handleError(message) {
  showNotification(message, 'error');
}

// Render available stocks
function renderAvailableStocks() {
  availableStocksDiv.innerHTML = '';
  
  Object.keys(stocksData).forEach(ticker => {
    const stock = stocksData[ticker];
    const isSubscribed = subscribedStocks.has(ticker);
    const icon = STOCK_ICONS[ticker] || '📈';
    
    const card = document.createElement('div');
    card.className = 'stock-card';
    card.setAttribute('data-ticker', ticker);
    
    card.innerHTML = `
      <div class="stock-header">
        <div class="stock-ticker">${ticker}</div>
        <div class="stock-icon">${icon}</div>
      </div>
      <div class="stock-name">${stock.name}</div>
      <div class="stock-price">$${stock.basePrice.toFixed(2)}</div>
      <div class="stock-actions">
        <button class="btn-subscribe" onclick="subscribe('${ticker}')" ${isSubscribed ? 'disabled' : ''}>
          ${isSubscribed ? '✓ Subscribed' : 'Subscribe'}
        </button>
      </div>
    `;
    
    availableStocksDiv.appendChild(card);
  });
}

// Subscribe to a stock
function subscribe(ticker) {
  if (!subscribedStocks.has(ticker)) {
    socket.emit('subscribe', ticker);
  }
}

// Unsubscribe from a stock
function unsubscribe(ticker) {
  if (subscribedStocks.has(ticker)) {
    socket.emit('unsubscribe', ticker);
  }
}

// Update stock card buttons
function updateStockCardButtons(ticker, isSubscribed) {
  const card = document.querySelector(`[data-ticker="${ticker}"]`);
  if (card) {
    const btn = card.querySelector('.btn-subscribe');
    if (btn) {
      btn.textContent = isSubscribed ? '✓ Subscribed' : 'Subscribe';
      btn.disabled = isSubscribed;
    }
  }
}

// Render portfolio
function renderPortfolio() {
  if (subscribedStocks.size === 0) {
    subscribedStocksDiv.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <h3>No stocks in your portfolio</h3>
        <p>Subscribe to stocks above to start tracking prices in real-time</p>
      </div>
    `;
    return;
  }
  
  subscribedStocksDiv.innerHTML = '';
  
  subscribedStocks.forEach(ticker => {
    const stock = stocksData[ticker];
    const currentPrice = previousPrices[ticker] || stock.basePrice;
    const icon = STOCK_ICONS[ticker] || '📈';
    
    const card = document.createElement('div');
    card.className = 'portfolio-card';
    card.setAttribute('data-portfolio-ticker', ticker);
    
    card.innerHTML = `
      <div class="portfolio-header">
        <div class="portfolio-ticker">${ticker}</div>
        <div class="portfolio-icon">${icon}</div>
      </div>
      <div class="portfolio-name">${stock.name}</div>
      <div class="portfolio-price" data-price="${currentPrice}">$${currentPrice.toFixed(2)}</div>
      <div class="price-change price-neutral">
        <span class="change-icon">—</span>
        <span class="change-value">$0.00 (0.00%)</span>
      </div>
      <div class="stock-actions">
        <button class="btn-unsubscribe" onclick="unsubscribe('${ticker}')">
          Unsubscribe
        </button>
      </div>
    `;
    
    subscribedStocksDiv.appendChild(card);
  });
}

// Update portfolio card with new price
function updatePortfolioCard(ticker, newPrice, oldPrice) {
  const card = document.querySelector(`[data-portfolio-ticker="${ticker}"]`);
  if (!card) return;
  
  const priceElement = card.querySelector('.portfolio-price');
  const changeElement = card.querySelector('.price-change');
  const changeIconElement = changeElement.querySelector('.change-icon');
  const changeValueElement = changeElement.querySelector('.change-value');
  
  // Calculate change
  const priceDiff = oldPrice ? newPrice - oldPrice : 0;
  const percentChange = oldPrice ? ((priceDiff / oldPrice) * 100) : 0;
  
  // Update price with animation
  priceElement.textContent = `$${newPrice.toFixed(2)}`;
  
  if (priceDiff > 0) {
    priceElement.classList.remove('price-flash-down');
    priceElement.classList.add('price-flash-up');
    changeElement.className = 'price-change price-up';
    changeIconElement.textContent = '▲';
    changeValueElement.textContent = `$${Math.abs(priceDiff).toFixed(2)} (+${percentChange.toFixed(2)}%)`;
  } else if (priceDiff < 0) {
    priceElement.classList.remove('price-flash-up');
    priceElement.classList.add('price-flash-down');
    changeElement.className = 'price-change price-down';
    changeIconElement.textContent = '▼';
    changeValueElement.textContent = `$${Math.abs(priceDiff).toFixed(2)} (${percentChange.toFixed(2)}%)`;
  } else {
    changeElement.className = 'price-change price-neutral';
    changeIconElement.textContent = '—';
    changeValueElement.textContent = `$0.00 (0.00%)`;
  }
  
  // Remove animation class after animation completes
  setTimeout(() => {
    priceElement.classList.remove('price-flash-up', 'price-flash-down');
  }, 500);
}

// Update subscribed count
function updateSubscribedCount() {
  subscribedCountSpan.textContent = subscribedStocks.size;
}

// Show notification
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  
  const icons = {
    success: '✓',
    error: '✕',
    info: 'ℹ'
  };
  
  notification.innerHTML = `
    <div class="notification-icon">${icons[type] || 'ℹ'}</div>
    <div class="notification-message">${message}</div>
  `;
  
  notificationsDiv.appendChild(notification);
  
  // Auto remove after 4 seconds
  setTimeout(() => {
    notification.style.animation = 'slideInRight 0.3s ease-out reverse';
    setTimeout(() => notification.remove(), 300);
  }, 4000);
}

// Validate email
function isValidEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

// Initialize
console.log('🚀 Stock Dashboard Client Initialized');
console.log('📊 Ready to connect to real-time market data');
