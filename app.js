// ── Theme Selector ──

const themeBtns = document.querySelectorAll('.style-btn');

themeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.theme;
    themeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (theme === 'dark') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  });
});

// ── Wallet Helpers ──

function getBalance() {
  return parseFloat(localStorage.getItem('wallet_balance') || '0');
}

function setBalance(v) {
  localStorage.setItem('wallet_balance', v.toFixed(2));
  localStorage.setItem('wallet_updated', new Date().toLocaleString());
}

function addWalletTx(type, amount, desc, note) {
  const list = JSON.parse(localStorage.getItem('wallet_tx') || '[]');
  list.push({
    id: Date.now(),
    date: new Date().toLocaleString(),
    type,
    amount: amount.toFixed(2),
    desc,
    note: note || '',
  });
  localStorage.setItem('wallet_tx', JSON.stringify(list));
}

function updateNavBalance() {
  const el = document.getElementById('nav-balance');
  if (el) el.textContent = '$' + getBalance().toFixed(2);
}

// ── Auth Nav ──

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('current_user') || 'null');
  } catch (err) {
    return null;
  }
}

function setCurrentUser(user) {
  if (!user) {
    localStorage.removeItem('current_user');
    return;
  }
  localStorage.setItem('current_user', JSON.stringify(user));
}

function clearCurrentUser() {
  localStorage.removeItem('current_user');
}

function renderNavAuth() {
  const el = document.getElementById('nav-auth');
  if (!el) return;

  const user = getCurrentUser();
  if (user) {
    el.innerHTML =
      '<span class="nav-user">Hi, ' + escapeHtml(user.name) + '</span>' +
      '<button class="btn btn-outline nav-logout" onclick="logoutUser()">Logout</button>';
  } else {
    el.innerHTML =
      '<a href="login.html" class="btn btn-outline">Login</a>' +
      '<a href="register.html" class="btn btn-outline">Register</a>';
  }
}

function logoutUser() {
  clearCurrentUser();
  renderNavAuth();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

window.addEventListener('storage', function (event) {
  if (event.key === 'current_user') {
    renderNavAuth();
  }
});

// ── Card Selection ──

function selectPlan(card) {
  document.querySelectorAll('.pricing-card').forEach(c => {
    c.classList.remove('selected');
    c.setAttribute('aria-pressed', 'false');
  });
  card.classList.add('selected');
  card.setAttribute('aria-pressed', 'true');

  const plan  = card.dataset.plan;
  const price = getSelectedPrice(card);
  const buyBtn = document.querySelector('.buy-bar .btn');

  document.getElementById('buy-bar-plan').textContent  = plan;
  document.getElementById('buy-bar-price').textContent = price;
  document.getElementById('buy-bar').classList.add('visible');

  if (buyBtn) {
    if (plan === 'Starter') buyBtn.textContent = 'Get Starter →';
    else if (plan === 'Enterprise') buyBtn.textContent = 'Talk to Sales →';
    else buyBtn.textContent = 'Buy ' + plan + ' →';
  }
}

function getSelectedPrice(card) {
  const size = card.querySelector('select')?.value || '3 Days';
  const sizeKey = 'data-price-' + size.toLowerCase().replace(/\s+/g, '-');
  return card.getAttribute(sizeKey) || card.dataset.price || '$0';
}

function setProductSize(select) {
  const card = select.closest('.pricing-card');
  const sizeLabel = card?.querySelector('.selected-size');
  const priceLabel = card?.querySelector('.price');

  if (sizeLabel) {
    sizeLabel.textContent = select.value;
  }

  if (priceLabel) {
    priceLabel.textContent = getSelectedPrice(card);
  }

  if (card?.classList.contains('selected')) {
    document.getElementById('buy-bar-price').textContent = getSelectedPrice(card);
  }
}

function selectAndBuy(card) {
  selectPlan(card);
  handlePurchase(card.dataset.plan);
}

// ── Purchase Modal ──

let selectedPlan = '';

const PLAN_PRICES = {
  Starter:    0,
  Pro:        9,
  Enterprise: 1000,
};

const TAX_RATE = 0.10;

function getPurchaseTotal(plan) {
  const base  = PLAN_PRICES[plan] ?? 0;
  const tax   = parseFloat((base * TAX_RATE).toFixed(2));
  const total = parseFloat((base + tax).toFixed(2));
  return { base, tax, total };
}

function calcInvoice(plan) {
  const { base, tax, total } = getPurchaseTotal(plan);

  document.getElementById('inv-plan').textContent  = plan;
  document.getElementById('inv-price').textContent = base === 0 ? 'Free' : '$' + base.toFixed(2);
  document.getElementById('inv-tax').textContent   = base === 0 ? '$0.00' : '$' + tax.toFixed(2);
  document.getElementById('inv-total').textContent = base === 0 ? 'Free' : '$' + total.toFixed(2);

  updatePaymentUI(plan);
}

function updatePaymentUI(plan) {
  const { total } = getPurchaseTotal(plan);
  const isFree    = total === 0;
  const balance   = getBalance();

  document.getElementById('modal-wallet-bal').textContent = '$' + balance.toFixed(2);
  document.getElementById('pay-method-section').style.display = isFree ? 'none' : 'block';

  if (isFree) {
    document.getElementById('pay-insufficient').style.display = 'none';
    document.getElementById('confirm-btn').disabled = false;
    return;
  }

  const insufficient = balance < total;
  document.getElementById('pay-insufficient').style.display = insufficient ? 'block' : 'none';
  document.getElementById('confirm-btn').disabled = insufficient;
}

function setPayMethod(method) {
  document.querySelectorAll('.pay-method-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.method === method);
  });

  updatePaymentUI(selectedPlan);
}

function handlePurchase(plan) {
  selectedPlan = plan;

  document.getElementById('plan-name').textContent = plan;
  document.getElementById('modal').classList.add('active');
  document.getElementById('modal-success').style.display = 'none';
  document.getElementById('modal-actions').style.display = 'flex';
  document.querySelector('.modal > h3').style.display = 'block';
  document.getElementById('modal-desc').style.display = 'block';
  document.querySelector('.modal .invoice').style.display = 'block';

  document.querySelectorAll('.pay-method-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.method === 'wallet');
  });

  const user = getCurrentUser();

  document.getElementById('name-input').value  = user ? user.name : '';
  document.getElementById('phone-input').value = '';

  calcInvoice(plan);
}

function closeModal() {
  document.getElementById('name-input').style.display = '';
  document.getElementById('phone-input').style.display = '';
  document.getElementById('modal').classList.remove('active');
}

function getUsers() {
  return JSON.parse(localStorage.getItem('users') || '[]');
}

async function savePurchaseToServer(record) {
  try {
    await fetch('/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  } catch (err) {
    console.warn('Unable to sync purchase to server', err);
  }
}

async function submitPurchase() {
  const name  = document.getElementById('name-input').value.trim();
  const phone = document.getElementById('phone-input').value.trim();

  if (!name || !phone) {
    alert('Please enter your name and phone number.');
    return;
  }

  const { base, tax, total } = getPurchaseTotal(selectedPlan);

  if (total > 0) {
    const balance = getBalance();
    if (balance < total) {
      alert('Insufficient wallet balance. Please recharge your wallet first.');
      return;
    }
    setBalance(balance - total);
    addWalletTx('purchase', total, 'Purchase - ' + selectedPlan + ' plan', 'By ' + name);
    updateNavBalance();
  }

  const currentUser = getCurrentUser();
  const account = currentUser ? getUsers().find(u => u.username === currentUser.username) : null;
  const receivePermission = account?.receivePermission === true;

  const recordId = Date.now();
  const record = {
    id:       recordId,
    date:     new Date().toLocaleString(),
    name,
    username: account?.username || '',
    phone,
    plan:     selectedPlan,
    price:    base === 0 ? 'Free' : '$' + base.toFixed(2),
    tax:      '$' + tax.toFixed(2),
    total:    base === 0 ? 'Free' : '$' + total.toFixed(2),
    status:   'Confirmed',
    payment:  total === 0 ? 'Free' : 'Wallet',
    receivePermission,
  };

  const existing = JSON.parse(localStorage.getItem('purchases') || '[]');
  existing.push(record);
  localStorage.setItem('purchases', JSON.stringify(existing));

  await savePurchaseToServer(record);

  const synced = JSON.parse(localStorage.getItem('wallet_synced_ids') || '[]');
  synced.push(recordId);
  localStorage.setItem('wallet_synced_ids', JSON.stringify(synced));

  document.querySelector('.modal > h3').style.display = 'none';
  document.getElementById('modal-desc').style.display = 'none';
  document.querySelector('.modal .invoice').style.display = 'none';
  document.getElementById('pay-method-section').style.display = 'none';
  document.getElementById('modal-actions').style.display = 'none';
  document.getElementById('name-input').style.display = 'none';
  document.getElementById('phone-input').style.display = 'none';

  document.getElementById('success-msg').textContent =
    'Thank you, ' + name + '! Your ' + selectedPlan + ' plan is active. Confirmation sent to ' + phone + '.';
  document.getElementById('modal-success').style.display = 'block';
}

document.getElementById('modal').addEventListener('click', function (e) {
  if (e.target === this) closeModal();
});

// ── FAQ Accordion ──

function toggleFaq(btn) {
  const answer = btn.nextElementSibling;
  const isOpen = btn.classList.contains('open');

  document.querySelectorAll('.faq-question.open').forEach(q => {
    q.classList.remove('open');
    q.nextElementSibling.classList.remove('show');
  });

  if (!isOpen) {
    btn.classList.add('open');
    answer.classList.add('show');
  }
}

document.querySelectorAll('.pricing-card').forEach(card => {
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectPlan(card);
    }
  });
});

// ── Init ──

renderNavAuth();
const defaultPlanCard = document.querySelector('.pricing-card.featured') || document.querySelector('.pricing-card');
if (defaultPlanCard) {
  selectPlan(defaultPlanCard);
}
