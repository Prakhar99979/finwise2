/* script.js - FinWise
   Restored, tested, modular:
   Storage, Utils, Charts, UI, App
   All data in localStorage. Charts: Chart.js CDN loaded in HTML.
*/

(() => {
  /* ---------------------------
     Storage Layer (localStorage)
     --------------------------- */
  class Storage {
    constructor() {
      this.TX_KEY = 'fw_transactions_v1';
      this.CAT_KEY = 'fw_categories_v1';
      this.defaults();
    }

    defaults() {
      if (!localStorage.getItem(this.CAT_KEY)) {
        const defaultCategories = [
          { id: 'food', name: 'Food' },
          { id: 'shopping', name: 'Shopping' },
          { id: 'bills', name: 'Bills' },
          { id: 'travel', name: 'Travel' },
          { id: 'entertainment', name: 'Entertainment' },
          { id: 'groceries', name: 'Groceries' },
          { id: 'health', name: 'Health' },
          { id: 'salary', name: 'Salary' },
          { id: 'uncategorized', name: 'Uncategorized' }
        ];
        localStorage.setItem(this.CAT_KEY, JSON.stringify(defaultCategories));
      }

      if (!localStorage.getItem(this.TX_KEY)) {
        localStorage.setItem(this.TX_KEY, JSON.stringify([]));
      }
    }

    getTransactions() {
      try {
        return JSON.parse(localStorage.getItem(this.TX_KEY) || '[]');
      } catch (e) { return []; }
    }

    saveTransactions(txs) {
      localStorage.setItem(this.TX_KEY, JSON.stringify(txs));
    }

    getCategories() {
      try {
        return JSON.parse(localStorage.getItem(this.CAT_KEY) || '[]');
      } catch (e) { return []; }
    }

    saveCategories(cats) {
      localStorage.setItem(this.CAT_KEY, JSON.stringify(cats));
    }

    addCategory(name) {
      const cats = this.getCategories();
      const id = name.toLowerCase().replace(/\s+/g,'-');
      if (cats.find(c => c.id === id)) return false;
      cats.push({ id, name });
      this.saveCategories(cats);
      return true;
    }

    removeCategory(id) {
      let cats = this.getCategories();
      cats = cats.filter(c => c.id !== id);
      this.saveCategories(cats);
      // mark transactions belonging to removed category as uncategorized
      const txs = this.getTransactions().map(tx => tx.category === id ? {...tx, category: 'uncategorized'} : tx);
      this.saveTransactions(txs);
    }
  }

  /* ---------------------------
     Utilities
     --------------------------- */
  const Utils = {
    formatCurrency(num) {
      const n = Number(num) || 0;
      return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    },
    formatDateTime(iso) {
      const d = new Date(iso);
      if (isNaN(d)) return '';
      return d.toLocaleString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    },
    uid(prefix='id') {
      return prefix + '_' + Math.random().toString(36).slice(2,9);
    }
  };

  /* ---------------------------
     Charts Manager (Chart.js)
     --------------------------- */
  class Charts {
    constructor() {
      this.pieChart = null;
      this.barChart = null;
      this.lineChart = null;
      this.init();
    }

    init() {
      const pieEl = document.getElementById('pieChart');
      if (pieEl) {
        const pieCtx = pieEl.getContext('2d');
        this.pieChart = new Chart(pieCtx, {
          type: 'pie',
          data: { labels: [], datasets: [{ data: [], backgroundColor: [] }] },
          options: { responsive: true, plugins: { legend: { position:'bottom' } } }
        });
      }

      const barEl = document.getElementById('barChart');
      if (barEl) {
        const barCtx = barEl.getContext('2d');
        this.barChart = new Chart(barCtx, {
          type: 'bar',
          data: { labels: [], datasets: [{ label: 'Income', data: [], backgroundColor: [] }, { label: 'Expense', data: [], backgroundColor: [] }] },
          options: { responsive: true, scales: { y: { beginAtZero:true }}, plugins:{legend:{position:'bottom'}} }
        });
      }

      const lineEl = document.getElementById('lineChart');
      if (lineEl) {
        const lineCtx = lineEl.getContext('2d');
        this.lineChart = new Chart(lineCtx, {
          type: 'line',
          data: { labels: [], datasets: [{ label: 'Expense', data: [], fill:false, tension:0.2 }] },
          options: { responsive:true, scales:{y:{beginAtZero:true}} }
        });
      }
    }

    _genColors(n) {
      const colors = [];
      for (let i = 0; i < n; i++) {
        const hue = Math.round((i * 360) / Math.max(n,1)) % 360;
        colors.push(`hsl(${hue} 70% 55%)`);
      }
      return colors;
    }

    updatePie(labels, values) {
      if (!this.pieChart) return;
      this.pieChart.data.labels = labels;
      this.pieChart.data.datasets[0].data = values;
      this.pieChart.data.datasets[0].backgroundColor = this._genColors(labels.length);
      this.pieChart.update();
    }

    updateBar(labels, incomeArr, expenseArr) {
      if (!this.barChart) return;
      this.barChart.data.labels = labels;
      this.barChart.data.datasets[0].data = incomeArr;
      this.barChart.data.datasets[1].data = expenseArr;
      this.barChart.data.datasets[0].backgroundColor = this._genColors(incomeArr.length).map(c => c.replace('55%)','70%)'));
      this.barChart.data.datasets[1].backgroundColor = this._genColors(expenseArr.length);
      this.barChart.update();
    }

    updateLine(labels, dataArr) {
      if (!this.lineChart) return;
      this.lineChart.data.labels = labels;
      this.lineChart.data.datasets[0].data = dataArr;
      this.lineChart.update();
    }
  }

  /* ---------------------------
     UI Layer
     --------------------------- */
  class UI {
    constructor(storage, charts) {
      this.storage = storage;
      this.charts = charts;

      // form elements
      this.txForm = document.getElementById('transactionForm');
      this.txType = document.getElementById('txType');
      this.txAmount = document.getElementById('txAmount');
      this.txCategory = document.getElementById('txCategory');
      this.txDate = document.getElementById('txDate');
      this.txNote = document.getElementById('txNote');
      this.editingId = document.getElementById('editingId');

      // other elements
      this.txTableBody = document.querySelector('#txTable tbody');
      this.totalIncomeEl = document.getElementById('totalIncome');
      this.totalExpenseEl = document.getElementById('totalExpense');
      this.balanceEl = document.getElementById('balanceDisplay');
      this.totalTxEl = document.getElementById('totalTransactions');
      this.totalCatEl = document.getElementById('totalCategories');
      this.categoryListEl = document.getElementById('categoryList');
      this.categorySummaryEl = document.getElementById('categorySummary');
      this.searchInput = document.getElementById('searchTransactions');

      // filters
      this.filterFrom = document.getElementById('filterFrom');
      this.filterTo = document.getElementById('filterTo');
      this.filterType = document.getElementById('filterType');
      this.applyFiltersBtn = document.getElementById('applyFilters');
      this.clearFiltersBtn = document.getElementById('clearFilters');

      this.initDom();
    }

    initDom() {
      // navigation
      document.querySelectorAll('.nav-item').forEach(btn =>
        btn.addEventListener('click', () => {
          document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          document.querySelectorAll('.section').forEach(s => s.classList.remove('active-section'));
          const id = 'section-' + btn.dataset.section;
          const section = document.getElementById(id);
          if (section) section.classList.add('active-section');
        })
      );

      // render categories & list
      this.renderCategoryOptions();
      this.renderCategoryList();

      // form submit
      if (this.txForm) {
        this.txForm.addEventListener('submit', e => {
          e.preventDefault();
          App.handleSaveTransaction();
        });
      }

      const resetBtn = document.getElementById('resetForm');
      if (resetBtn) resetBtn.addEventListener('click', () => this.resetForm());

      // category add
      const catForm = document.getElementById('categoryForm');
      if (catForm) {
        catForm.addEventListener('submit', e => {
          e.preventDefault();
          const val = document.getElementById('newCategory').value.trim();
          if (!val) return;
          if (this.storage.addCategory(val)) {
            this.renderCategoryOptions();
            this.renderCategoryList();
            document.getElementById('newCategory').value = '';
            App.recompute();
          } else {
            alert('Category already exists');
          }
        });
      }

      // delegate category delete
      this.categoryListEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.cat-delete');
        if (btn) {
          const id = btn.dataset.id;
          const name = btn.dataset.name || id;
          if (confirm('Remove category "' + name + '"? Transactions will become Uncategorized.')) {
            this.storage.removeCategory(id);
            this.renderCategoryOptions();
            this.renderCategoryList();
            App.recompute();
          }
        }
      });

      // table actions
      this.txTableBody.addEventListener('click', (e) => {
        const editBtn = e.target.closest('.tx-edit');
        const delBtn = e.target.closest('.tx-delete');
        if (editBtn) {
          App.editTransaction(editBtn.dataset.id);
        } else if (delBtn) {
          App.deleteTransaction(delBtn.dataset.id);
        }
      });

      // search
      if (this.searchInput) {
        this.searchInput.addEventListener('input', (e) => {
          const q = e.target.value.trim().toLowerCase();
          App.renderTable(q);
        });
      }

      // filters
      if (this.applyFiltersBtn) this.applyFiltersBtn.addEventListener('click', () => App.applyFilters());
      if (this.clearFiltersBtn) this.clearFiltersBtn.addEventListener('click', () => {
        this.filterFrom.value = '';
        this.filterTo.value = '';
        this.filterType.value = 'all';
        App.recompute();
      });

      // logout button
      const logoutBtn = document.getElementById('logoutBtn');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
          localStorage.removeItem('finwiseUser');
          // reload to show login screen
          window.location.reload();
        });
      }
    }

    renderCategoryOptions() {
      const cats = this.storage.getCategories();
      if (!this.txCategory) return;
      this.txCategory.innerHTML = '';
      cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        this.txCategory.appendChild(opt);
      });
    }

    renderCategoryList() {
      const cats = this.storage.getCategories();
      this.categoryListEl.innerHTML = '';
      cats.forEach(c => {
        const li = document.createElement('li');
        li.className = 'category-item';
        const meta = document.createElement('div');
        meta.className = 'meta';
        const smallTag = document.createElement('div');
        smallTag.className = 'small-tag';
        smallTag.textContent = c.name;
        const idLabel = document.createElement('div');
        idLabel.style.color = '#6b7280';
        idLabel.style.fontSize = '12px';
        idLabel.textContent = c.id;
        meta.appendChild(smallTag);
        meta.appendChild(idLabel);

        const actions = document.createElement('div');
        if (c.id !== 'uncategorized') {
          const delBtn = document.createElement('button');
          delBtn.className = 'btn ghost cat-delete';
          delBtn.textContent = 'Delete';
          delBtn.dataset.id = c.id;
          delBtn.dataset.name = c.name;
          actions.appendChild(delBtn);
        }

        li.appendChild(meta);
        li.appendChild(actions);
        this.categoryListEl.appendChild(li);
      });
      this.totalCatEl.textContent = cats.length;
    }

    resetForm() {
      if (!this.txForm) return;
      this.txForm.reset();
      if (this.editingId) this.editingId.value = '';
      if (this.txType) this.txType.value = 'expense';
      if (this.txDate) this.txDate.value = '';
      const saveBtn = document.getElementById('saveTx');
      if (saveBtn) saveBtn.textContent = 'Add';
    }

    populateForm(tx) {
      if (!tx) return;
      if (this.editingId) this.editingId.value = tx.id;
      if (this.txType) this.txType.value = tx.type;
      if (this.txAmount) this.txAmount.value = tx.amount;
      if (this.txCategory) this.txCategory.value = tx.category || 'uncategorized';
      if (this.txDate) {
        const local = new Date(tx.date);
        const tzOffset = local.getTimezoneOffset() * 60000;
        const isoLocal = new Date(local - tzOffset).toISOString().slice(0,16);
        this.txDate.value = isoLocal;
      }
      if (this.txNote) this.txNote.value = tx.note || '';
      const saveBtn = document.getElementById('saveTx');
      if (saveBtn) saveBtn.textContent = 'Save';

      // switch to dashboard view so user sees edit context
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      const dashBtn = document.querySelector('.nav-item[data-section="dashboard"]');
      if (dashBtn) dashBtn.classList.add('active');
      document.querySelectorAll('.section').forEach(s => s.classList.remove('active-section'));
      const dashSection = document.getElementById('section-dashboard');
      if (dashSection) dashSection.classList.add('active-section');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    renderTable(searchQ = '') {
      const all = this.storage.getTransactions().slice().sort((a,b)=> new Date(b.date)-new Date(a.date));
      const q = (searchQ || '').toLowerCase();
      const rows = all.filter(tx => {
        if (!q) return true;
        return (tx.note || '').toLowerCase().includes(q) ||
               (tx.category || '').toLowerCase().includes(q) ||
               (tx.type || '').toLowerCase().includes(q);
      });

      this.txTableBody.innerHTML = '';
      rows.forEach(tx => {
        const tr = document.createElement('tr');

        const tdDate = document.createElement('td');
        tdDate.innerHTML = Utils.formatDateTime(tx.date);

        const tdType = document.createElement('td');
        tdType.innerHTML = tx.type === 'income' ? '<span class="small-tag">Income</span>' : '<span class="small-tag">Expense</span>';

        const tdCat = document.createElement('td');
        tdCat.textContent = this.getCategoryName(tx.category);

        const tdNote = document.createElement('td');
        tdNote.textContent = tx.note || '';

        const tdAmt = document.createElement('td');
        tdAmt.style.fontWeight = '700';
        tdAmt.textContent = (tx.type === 'income' ? '' : '-') + Utils.formatCurrency(tx.amount);

        const tdActions = document.createElement('td');
        const editBtn = document.createElement('button');
        editBtn.className = 'btn ghost tx-edit';
        editBtn.dataset.id = tx.id;
        editBtn.textContent = 'Edit';
        const delBtn = document.createElement('button');
        delBtn.className = 'btn danger tx-delete';
        delBtn.dataset.id = tx.id;
        delBtn.textContent = 'Delete';
        tdActions.appendChild(editBtn);
        tdActions.appendChild(delBtn);

        tr.appendChild(tdDate);
        tr.appendChild(tdType);
        tr.appendChild(tdCat);
        tr.appendChild(tdNote);
        tr.appendChild(tdAmt);
        tr.appendChild(tdActions);

        this.txTableBody.appendChild(tr);
      });
    }

    getCategoryName(id) {
      const cats = this.storage.getCategories();
      const found = cats.find(c => c.id === id);
      return found ? found.name : 'Uncategorized';
    }

    renderSummary(txs = null) {
      const all = (txs || this.storage.getTransactions()).slice();
      const incomes = all.filter(t => t.type === 'income').reduce((s,v)=> s + Number(v.amount), 0);
      const expenses = all.filter(t => t.type === 'expense').reduce((s,v)=> s + Number(v.amount), 0);
      const balance = incomes - expenses;
      if (this.totalIncomeEl) this.totalIncomeEl.textContent = Utils.formatCurrency(incomes);
      if (this.totalExpenseEl) this.totalExpenseEl.textContent = Utils.formatCurrency(expenses);
      if (this.balanceEl) this.balanceEl.textContent = Utils.formatCurrency(balance);
      if (this.totalTxEl) this.totalTxEl.textContent = all.length;

      // category-wise summary (for expenses)
      const cats = this.storage.getCategories();
      const catMap = {};
      cats.forEach(c => catMap[c.id] = 0);
      all.filter(t => t.type === 'expense').forEach(t => {
        const key = t.category || 'uncategorized';
        catMap[key] = (catMap[key] || 0) + Number(t.amount);
      });

      if (this.categorySummaryEl) {
        this.categorySummaryEl.innerHTML = '';
        const entries = Object.entries(catMap).sort((a,b)=> b[1]-a[1]);
        entries.forEach(([id, amt]) => {
          const div = document.createElement('div');
          div.style.display = 'flex';
          div.style.justifyContent = 'space-between';
          div.style.padding = '8px 0';
          const left = document.createElement('div');
          left.textContent = this.getCategoryName(id);
          const right = document.createElement('div');
          right.style.fontWeight = '700';
          right.textContent = Utils.formatCurrency(amt);
          div.appendChild(left);
          div.appendChild(right);
          this.categorySummaryEl.appendChild(div);
        });

        // pie chart
        const positiveEntries = entries.filter(e => e[1] > 0);
        const pieLabels = positiveEntries.map(e => this.getCategoryName(e[0]));
        const pieValues = positiveEntries.map(e => e[1]);
        this.charts.updatePie(pieLabels, pieValues);
      }

      // monthly bar (last 12 months)
      const now = new Date();
      const months = [];
      const incomeArr = [];
      const expenseArr = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = d.toLocaleString('en-GB', { month: 'short', year: 'numeric' });
        months.push(key);
        const monthIncome = all.filter(tx => tx.type==='income' && (new Date(tx.date)).getMonth() === d.getMonth() && (new Date(tx.date)).getFullYear() === d.getFullYear()).reduce((s,v)=> s + Number(v.amount),0);
        const monthExpense = all.filter(tx => tx.type==='expense' && (new Date(tx.date)).getMonth() === d.getMonth() && (new Date(tx.date)).getFullYear() === d.getFullYear()).reduce((s,v)=> s + Number(v.amount),0);
        incomeArr.push(monthIncome);
        expenseArr.push(monthExpense);
      }
      this.charts.updateBar(months, incomeArr, expenseArr);

      // daily last 30 days
      const days = [];
      const dayVals = [];
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateKey = d.toLocaleDateString('en-GB', { day:'2-digit', month:'short' });
        days.push(dateKey);
        const dayTotal = all.filter(tx => tx.type==='expense' && new Date(tx.date).toDateString() === d.toDateString()).reduce((s,v)=> s + Number(v.amount), 0);
        dayVals.push(dayTotal);
      }
      this.charts.updateLine(days, dayVals);
    }
  }

  /* ---------------------------
     App orchestrator
     --------------------------- */
  const storage = new Storage();
  const charts = new Charts();
  const ui = new UI(storage, charts);

  const App = {
    init() {
      // set username if present
      const savedUser = localStorage.getItem('finwiseUser') || null;
      if (savedUser) {
        const nameEl = document.querySelector('.user-info .name');
        if (nameEl) nameEl.textContent = savedUser;
        const avatar = document.querySelector('.avatar');
        if (avatar) avatar.textContent = savedUser[0].toUpperCase();
      }
      this.recompute();
    },

    recompute() {
      ui.renderCategoryOptions();
      ui.renderCategoryList();
      ui.renderTable();
      ui.renderSummary();
    },

    handleSaveTransaction() {
      const id = ui.editingId.value || Utils.uid('tx');
      const type = ui.txType.value;
      const amount = Number(ui.txAmount.value) || 0;
      const category = ui.txCategory.value || 'uncategorized';
      const dateVal = ui.txDate.value ? new Date(ui.txDate.value).toISOString() : new Date().toISOString();
      const note = ui.txNote.value.trim();

      if (!amount || amount <= 0) {
        alert('Enter a valid amount.');
        return;
      }

      const txs = storage.getTransactions();
      const existingIndex = txs.findIndex(t => t.id === id);

      const txObj = { id, type, amount: Number(amount), category, date: dateVal, note };

      if (existingIndex >= 0) {
        txs[existingIndex] = txObj;
      } else {
        txs.push(txObj);
      }

      storage.saveTransactions(txs);
      ui.resetForm();
      this.recompute();

      const btn = document.getElementById('saveTx');
      if (btn) {
        btn.textContent = 'Added ✓';
        setTimeout(()=> btn.textContent = 'Add', 900);
      }
    },

    editTransaction(id) {
      const txs = storage.getTransactions();
      const tx = txs.find(t => t.id === id);
      if (!tx) return;
      ui.populateForm(tx);
    },

    deleteTransaction(id) {
      if (!confirm('Delete this transaction?')) return;
      let txs = storage.getTransactions();
      txs = txs.filter(t => t.id !== id);
      storage.saveTransactions(txs);
      this.recompute();
    },

    applyFilters() {
      const from = ui.filterFrom.value ? new Date(ui.filterFrom.value) : null;
      const to = ui.filterTo.value ? new Date(ui.filterTo.value) : null;
      const type = ui.filterType.value;

      const txs = storage.getTransactions().slice();
      const filtered = txs.filter(t => {
        const d = new Date(t.date);
        if (from && d < new Date(from.setHours(0,0,0,0))) return false;
        if (to && d > new Date(to.setHours(23,59,59,999))) return false;
        if (type !== 'all' && t.type !== type) return false;
        return true;
      });

      ui.renderTable('');
      ui.renderSummary(filtered);
    },

    renderTable(q) {
      ui.renderTable(q);
    }
  };

  // expose for debug
  window.App = App;
  window.Storage = storage;

  /* ---------------------------
     LOGIN / UI boot
     --------------------------- */
  const loginScreen = document.getElementById('login-screen');
  const appRoot = document.getElementById('appRoot');
  const loginBtn = document.getElementById('loginBtn');
  const skipBtn = document.getElementById('skipBtn');
  const usernameInput = document.getElementById('username');

  function showLoginIfNeeded() {
    const saved = localStorage.getItem('finwiseUser');
    if (!saved) {
      if (appRoot) appRoot.classList.add('hidden');
      if (loginScreen) {
        loginScreen.classList.remove('hidden');
        loginScreen.setAttribute('aria-hidden', 'false');
      }
    } else {
      const nameEl = document.querySelector('.user-info .name');
      if (nameEl) nameEl.textContent = saved;
      const avatar = document.querySelector('.avatar');
      if (avatar) avatar.textContent = saved[0].toUpperCase();
      if (loginScreen) {
        loginScreen.classList.add('hidden');
        loginScreen.setAttribute('aria-hidden', 'true');
      }
      if (appRoot) appRoot.classList.remove('hidden');
    }
  }

  if (loginBtn) {
    loginBtn.addEventListener('click', () => {
      const name = (usernameInput && usernameInput.value.trim()) || '';
      if (!name) return alert('Enter your name to continue (or use Skip).');
      localStorage.setItem('finwiseUser', name);
      showLoginIfNeeded();
    });
  }

  if (skipBtn) {
    skipBtn.addEventListener('click', () => {
      const guest = 'Guest';
      localStorage.setItem('finwiseUser', guest);
      showLoginIfNeeded();
    });
  }

  // initialize date input to local now
  const dateInput = document.getElementById('txDate');
  if (dateInput && !dateInput.value) {
    const tzOffset = new Date().getTimezoneOffset() * 60000;
    const isoLocal = new Date(Date.now() - tzOffset).toISOString().slice(0,16);
    dateInput.value = isoLocal;
  }

  // run
  showLoginIfNeeded();
  App.init();

})();
