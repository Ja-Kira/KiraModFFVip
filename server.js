const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();
app.use(express.json());

const DB_PATH = path.join(__dirname, 'users.json');
const PURCHASES_PATH = path.join(__dirname, 'purchases.json');
function readDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8') || '[]');
  } catch (e) {
    return [];
  }
}
function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}
function readPurchases() {
  try {
    return JSON.parse(fs.readFileSync(PURCHASES_PATH, 'utf8') || '[]');
  } catch (e) {
    return [];
  }
}
function writePurchases(data) {
  fs.writeFileSync(PURCHASES_PATH, JSON.stringify(data, null, 2));
}
function isAuthorizedAdmin(req) {
  const adminPassword = req.get('x-admin-password') || req.query.adminPassword || '';
  const expectedPassword = process.env.ADMIN_PASSWORD || 'kuipu';
  return adminPassword === expectedPassword;
}

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function buildUsername(name, email, users) {
  const base = String(name || email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'user';
  let candidate = base;
  let suffix = 1;
  while (users.some(u => u.username === candidate)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!email || !password || !name) return res.status(400).json({ error: 'Missing fields' });

  const users = readDB();
  if (users.find(u => u.email === email)) return res.status(409).json({ error: 'Email exists' });

  const hash = bcrypt.hashSync(password, 10);
  const user = { id: Date.now(), name, email, username: buildUsername(name, email, users), passwordHash: hash, createdAt: new Date().toISOString() };
  users.push(user);
  writeDB(users);
  const out = { id: user.id, name: user.name, email: user.email, username: user.username };
  res.json({ user: out });
});

app.get('/api/users', (req, res) => {
  if (!isAuthorizedAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });

  const users = readDB().map(user => {
    const safeUser = { ...user };
    delete safeUser.passwordHash;
    delete safeUser.resetToken;
    delete safeUser.resetExpires;
    return safeUser;
  });

  res.json({ users });
});

app.get('/api/purchases', (req, res) => {
  if (!isAuthorizedAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  res.json({ purchases: readPurchases() });
});

app.post('/api/purchases', (req, res) => {
  const purchase = req.body || {};
  if (!purchase || !purchase.name) return res.status(400).json({ error: 'Missing fields' });

  const purchases = readPurchases();
  const normalized = {
    id: purchase.id || Date.now(),
    date: purchase.date || new Date().toLocaleString(),
    name: String(purchase.name || '').trim(),
    username: String(purchase.username || '').trim(),
    phone: String(purchase.phone || '').trim(),
    plan: String(purchase.plan || '').trim(),
    price: String(purchase.price || ''),
    tax: String(purchase.tax || ''),
    total: String(purchase.total || ''),
    status: String(purchase.status || 'Confirmed').trim(),
    payment: String(purchase.payment || '').trim(),
    receivePermission: Boolean(purchase.receivePermission),
  };

  purchases.push(normalized);
  writePurchases(purchases);
  res.json({ purchase: normalized, count: purchases.length });
});

app.put('/api/purchases/:id', (req, res) => {
  if (!isAuthorizedAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  const purchases = readPurchases();
  const index = purchases.findIndex(p => String(p.id) === String(req.params.id));
  if (index === -1) return res.status(404).json({ error: 'Purchase not found' });

  purchases[index] = { ...purchases[index], ...req.body, id: purchases[index].id };
  writePurchases(purchases);
  res.json({ purchase: purchases[index] });
});

app.delete('/api/purchases', (req, res) => {
  if (!isAuthorizedAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  writePurchases([]);
  res.json({ ok: true });
});

app.delete('/api/purchases/:id', (req, res) => {
  if (!isAuthorizedAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  const purchases = readPurchases().filter(p => String(p.id) !== String(req.params.id));
  writePurchases(purchases);
  res.json({ ok: true });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
  const users = readDB();
  const user = users.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = bcrypt.compareSync(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ user: { id: user.id, name: user.name, email: user.email, username: user.username } });
});

app.post('/api/forgot', async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'Missing email' });
  const users = readDB();
  const user = users.find(u => u.email === email);
  if (!user) return res.status(200).json({ ok: true }); // don't reveal existence

  const token = crypto.randomBytes(20).toString('hex');
  const expires = Date.now() + 1000 * 60 * 60; // 1 hour
  user.resetToken = token;
  user.resetExpires = expires;
  writeDB(users);

  const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const resetLink = `${base}/reset.html?token=${token}&email=${encodeURIComponent(email)}`;

  const mailOptions = {
    from: process.env.FROM_EMAIL || process.env.SMTP_USER,
    to: email,
    subject: 'WebBuy Password Reset',
    text: `You requested a password reset. Use this link to reset your password: ${resetLink}\n\nIf you didn't request this, ignore.`,
    html: `<p>You requested a password reset. Click the link below to reset your password (valid 1 hour):</p><p><a href="${resetLink}">${resetLink}</a></p>`,
  };

  try {
    await transporter.sendMail(mailOptions);
    res.json({ ok: true });
  } catch (err) {
    console.error('Mail error', err);
    res.status(500).json({ error: 'Failed to send email' });
  }
});

app.post('/api/reset', async (req, res) => {
  const { email, token, password } = req.body || {};
  if (!email || !token || !password) return res.status(400).json({ error: 'Missing fields' });
  const users = readDB();
  const user = users.find(u => u.email === email && u.resetToken === token && u.resetExpires > Date.now());
  if (!user) return res.status(400).json({ error: 'Invalid or expired token' });
  user.passwordHash = await bcrypt.hash(password, 10);
  delete user.resetToken;
  delete user.resetExpires;
  writeDB(users);
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname)));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Server running on port', port));
