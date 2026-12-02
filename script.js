import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBeU9BVl5uutfqn4Pyz8xwTHFvm4OX6hog",
  authDomain: "budget-overzicht.firebaseapp.com",
  projectId: "budget-overzicht",
  storageBucket: "budget-overzicht.firebasestorage.app",
  messagingSenderId: "134827123638",
  appId: "1:134827123638:web:bbef1ee02f7c96d28e5717",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const STORAGE_KEY = "budget-overzicht-transactions";
const SYNC_CODE_KEY = "budget-overzicht-sync-code";

const toastEl = document.getElementById("toast");
const form = document.getElementById("transaction-form");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const dateInput = document.getElementById("date");
const typeInput = document.getElementById("type");
const list = document.getElementById("transaction-list");
const emptyMessage = document.getElementById("empty-message");
const clearAllButton = document.getElementById("clear-all");

const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const totalBalanceEl = document.getElementById("total-balance");

const syncCodeValueEl = document.getElementById("sync-code-value");
const copySyncCodeButton = document.getElementById("copy-sync-code");
const toggleJoinButton = document.getElementById("toggle-join");
const rotateSyncCodeButton = document.getElementById("rotate-sync-code");
const syncJoinPanel = document.getElementById("sync-join");
const joinCodeInput = document.getElementById("join-code-input");
const joinCodeButton = document.getElementById("join-code-button");
const syncStatusEl = document.getElementById("sync-status");

const importFileInput = document.getElementById("import-file");
const importStatusEl = document.getElementById("import-status");

const categoryInput = document.getElementById("category");
const categoryChartEl = document.getElementById("category-chart");
const chartEmptyMessage = document.getElementById("chart-empty-message");
const exportExcelButton = document.getElementById("export-excel");

const toggleBudgetButton = document.getElementById("toggle-budget");
const budgetForm = document.getElementById("budget-form");

const accountFilterEl = document.getElementById("account-filter");
const accountInput = document.getElementById("account");
const internalInput = document.getElementById("internal-transfer");

const EXPENSE_CATEGORIES = [
  { id: "boodschappen", label: "Boodschappen", color: "#2a78d6" },
  { id: "wonen", label: "Wonen", color: "#eb6834" },
  { id: "vervoer", label: "Vervoer", color: "#1baf7a" },
  { id: "abonnementen", label: "Abonnementen", color: "#eda100" },
  { id: "gezondheid", label: "Gezondheid", color: "#e87ba4" },
  { id: "horeca", label: "Horeca & uitjes", color: "#008300" },
  { id: "kleding", label: "Kleding & shopping", color: "#4a3aa7" },
  { id: "kinderopvang", label: "Kinderopvang", color: "#7c5e3c" },
  { id: "overig", label: "Overig", color: "#e34948" },
];

const INCOME_CATEGORIES = [
  { id: "salaris", label: "Salaris" },
  { id: "uitkering", label: "Toeslag/uitkering" },
  { id: "overig-inkomen", label: "Overig" },
];

const EXPENSE_KEYWORDS = [
  ["boodschappen", /albert heijn|\bah\b|jumbo|lidl|aldi|\bplus\b|coop|nettorama|dirk|vomar|\bspar\b|ekoplaza|makro|markt|kruidvat/i],
  ["vervoer", /shell|esso|\bbp\b|total|tango|tinq|parkeren|\bns\b|ov-?chipkaart|uber|brandstoffen|tankstation/i],
  ["wonen", /\bvve\b|hypotheek|\bhuur\b|energiedirect|eneco|vattenfall|essent|waterbedrijf|vitens|woningcorporatie|energiewacht/i],
  ["abonnementen", /netflix|spotify|videoland|disney|ziggo|\bkpn\b|telfort|vodafone|t-mobile|youfone|simpel|amazon prime/i],
  ["gezondheid", /apotheek|huisarts|tandarts|zorgverzekeraar|zilveren kruis|\bcz\b|\bvgz\b|menzis|fysio|zekur|unive/i],
  ["horeca", /cafe|café|restaurant|mcdonald|\bkfc\b|pathe|bioscoop|domino|thuisbezorgd|deliveroo|sumup/i],
  ["kleding", /h&m|zara|primark|wehkamp|zalando|bijenkorf|c&a\b/i],
  ["kinderopvang", /kinderopvang|kinderdagverblijf|peuterspeelzaal|\bbso\b/i],
];

const INCOME_KEYWORDS = [
  ["salaris", /salaris|\bloon\b|payroll/i],
  ["uitkering", /\buwv\b|belastingdienst|toeslag|duo\b/i],
];

function categoriesForType(type) {
  return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

function getCategory(tx) {
  const list = categoriesForType(tx.type);
  const fallbackId = tx.type === "income" ? "overig-inkomen" : "overig";
  const id = tx.category || fallbackId;
  return list.find((c) => c.id === id) || list.find((c) => c.id === fallbackId);
}

function guessCategory(rawDescription, type) {
  const text = String(rawDescription || "");
  const keywords = type === "income" ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const [id, regex] of keywords) {
    if (regex.test(text)) return id;
  }
  return type === "income" ? "overig-inkomen" : "overig";
}

function populateCategoryOptions(type) {
  const cats = categoriesForType(type);
  categoryInput.innerHTML = cats.map((c) => `<option value="${c.id}">${c.label}</option>`).join("");
}

function loadLocalTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalTransactions(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(value);
}

function formatDate(value) {
  const date = new Date(value);
  return date.toLocaleDateString("nl-NL", { day: "2-digit", month: "2-digit", year: "numeric" });
}

let toastTimeout = null;

function showToast(message, variant) {
  clearTimeout(toastTimeout);
  toastEl.textContent = message;
  toastEl.className = "toast show" + (variant ? ` ${variant}` : "");
  toastTimeout = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2500);
}

function excelDateToIso(value) {
  if (value instanceof Date && !isNaN(value)) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "number") {
    const str = String(Math.trunc(value));
    if (str.length === 8) {
      return `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`;
    }
  }
  const str = String(value || "").trim();
  const isoLike = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (isoLike) {
    return `${isoLike[1]}-${isoLike[2]}-${isoLike[3]}`;
  }
  const dayFirst = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dayFirst) {
    return `${dayFirst[3]}-${dayFirst[2].padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}`;
  }
  return null;
}

function parseAmount(value) {
  if (typeof value === "number") return value;
  const normalized = String(value || "").trim().replace(/\./g, "").replace(",", ".");
  const num = parseFloat(normalized);
  return isNaN(num) ? null : num;
}

function cleanImportedDescription(raw) {
  const text = String(raw || "").trim();

  const nameMatch = text.match(/\/NAME\/([^/]+)/);
  if (nameMatch) {
    let name = nameMatch[1].trim();
    const remiMatch = text.match(/\/REMI\/([^/]+)/);
    if (remiMatch && remiMatch[1].trim()) {
      name += ` – ${remiMatch[1].trim().slice(0, 40)}`;
    }
    return name;
  }

  const beaMatch = text.match(/Betaalpas\s+(.+?)\s*,\s*PAS/i);
  if (beaMatch) {
    return beaMatch[1].replace(/\s+/g, " ").trim();
  }

  return text.replace(/\s+/g, " ").slice(0, 80);
}

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function findColumnIndex(headerRow, names) {
  for (let i = 0; i < headerRow.length; i++) {
    const cell = String(headerRow[i] || "").trim().toLowerCase();
    if (names.includes(cell)) return i;
  }
  return -1;
}

function generateSyncCode() {
  if (crypto.randomUUID) {
    return crypto.randomUUID().split("-").slice(0, 2).join("-");
  }
  return Math.random().toString(36).slice(2, 10);
}

let transactions = loadLocalTransactions();
let budget = {};
let accountLabels = {};
let activeAccountFilter = null;
let syncCode = localStorage.getItem(SYNC_CODE_KEY) || generateSyncCode();
localStorage.setItem(SYNC_CODE_KEY, syncCode);

let unsubscribeSync = null;

function knownAccountLabels() {
  return [...new Set(Object.values(accountLabels))];
}

function renderAccountFilter() {
  const labels = knownAccountLabels();

  if (labels.length < 2) {
    accountFilterEl.classList.add("hidden");
    accountFilterEl.innerHTML = "";
    if (activeAccountFilter) {
      activeAccountFilter = null;
    }
    return;
  }

  accountFilterEl.classList.remove("hidden");
  accountFilterEl.innerHTML = "";

  const makePill = (label, value) => {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "account-pill" + (activeAccountFilter === value ? " active" : "");
    pill.textContent = label;
    pill.addEventListener("click", () => {
      activeAccountFilter = value;
      render();
    });
    return pill;
  };

  accountFilterEl.appendChild(makePill("Alle", null));
  labels.forEach((label) => accountFilterEl.appendChild(makePill(label, label)));
}

function populateAccountOptions() {
  const labels = knownAccountLabels();
  if (labels.length < 2) {
    accountInput.classList.add("hidden");
    accountInput.innerHTML = "";
    return;
  }
  accountInput.classList.remove("hidden");
  accountInput.innerHTML = "";
  labels.forEach((l) => {
    const option = document.createElement("option");
    option.value = l;
    option.textContent = l;
    accountInput.appendChild(option);
  });
}

function renderBudgetForm() {
  budgetForm.innerHTML = "";

  EXPENSE_CATEGORIES.forEach((cat) => {
    const row = document.createElement("div");
    row.className = "budget-row";

    const label = document.createElement("label");
    const dot = document.createElement("span");
    dot.className = "chart-dot";
    dot.style.background = cat.color;
    label.appendChild(dot);
    label.appendChild(document.createTextNode(cat.label));

    const input = document.createElement("input");
    input.type = "number";
    input.step = "0.01";
    input.min = "0";
    input.placeholder = "€ 0,00";
    input.dataset.categoryId = cat.id;
    input.value = budget[cat.id] || "";

    row.appendChild(label);
    row.appendChild(input);
    budgetForm.appendChild(row);
  });

  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.className = "budget-save";
  saveButton.textContent = "Begroting opslaan";
  budgetForm.appendChild(saveButton);
}

function render() {
  list.innerHTML = "";

  renderAccountFilter();

  const visible = activeAccountFilter
    ? transactions.filter((tx) => tx.account === activeAccountFilter)
    : transactions;

  const sorted = [...visible].sort((a, b) => new Date(b.date) - new Date(a.date));

  sorted.forEach((tx) => {
    const li = document.createElement("li");

    const info = document.createElement("div");
    info.className = "tx-info";

    const description = document.createElement("span");
    description.className = "tx-description";
    description.textContent = tx.description;

    const meta = document.createElement("div");
    meta.className = "tx-meta";

    const date = document.createElement("span");
    date.className = "tx-date";
    date.textContent = formatDate(tx.date);

    const categorySelect = document.createElement("select");
    categorySelect.className = "tx-category-select";
    categoriesForType(tx.type).forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat.id;
      option.textContent = cat.label;
      categorySelect.appendChild(option);
    });
    categorySelect.value = getCategory(tx).id;
    categorySelect.addEventListener("change", () => updateCategory(tx.id, categorySelect.value));

    meta.appendChild(date);
    meta.appendChild(categorySelect);

    if (tx.account) {
      const accountEl = document.createElement("span");
      accountEl.className = "tx-account";
      accountEl.textContent = tx.account;
      meta.appendChild(accountEl);
    }

    const internalLabel = document.createElement("label");
    internalLabel.className = "tx-internal-toggle";
    const internalCheckbox = document.createElement("input");
    internalCheckbox.type = "checkbox";
    internalCheckbox.checked = !!tx.internal;
    internalCheckbox.addEventListener("change", () => updateInternal(tx.id, internalCheckbox.checked));
    internalLabel.appendChild(internalCheckbox);
    internalLabel.appendChild(document.createTextNode("Interne overboeking"));
    meta.appendChild(internalLabel);

    info.appendChild(description);
    info.appendChild(meta);

    const right = document.createElement("div");
    right.className = "tx-right";

    const amount = document.createElement("span");
    amount.className = `tx-amount ${tx.type}${tx.internal ? " internal" : ""}`;
    const sign = tx.type === "income" ? "+" : "-";
    amount.textContent = `${sign} ${formatCurrency(tx.amount)}`;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "✕";
    deleteBtn.title = "Verwijderen";
    deleteBtn.addEventListener("click", () => deleteTransaction(tx.id));

    right.appendChild(amount);
    right.appendChild(deleteBtn);

    li.appendChild(info);
    li.appendChild(right);
    list.appendChild(li);
  });

  emptyMessage.classList.toggle("hidden", visible.length > 0);

  const counted = visible.filter((tx) => !tx.internal);

  const totalIncome = counted
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpense = counted
    .filter((tx) => tx.type === "expense")
    .reduce((sum, tx) => sum + tx.amount, 0);

  totalIncomeEl.textContent = formatCurrency(totalIncome);
  totalExpenseEl.textContent = formatCurrency(totalExpense);
  totalBalanceEl.textContent = formatCurrency(totalIncome - totalExpense);

  renderCategoryChart(counted);
}

function renderCategoryChart(sourceTransactions) {
  const totals = new Map();
  sourceTransactions
    .filter((tx) => tx.type === "expense")
    .forEach((tx) => {
      const cat = getCategory(tx);
      totals.set(cat.id, (totals.get(cat.id) || 0) + tx.amount);
    });

  const totalExpense = [...totals.values()].reduce((sum, v) => sum + v, 0);

  categoryChartEl.innerHTML = "";

  if (totalExpense <= 0) {
    chartEmptyMessage.classList.remove("hidden");
    return;
  }
  chartEmptyMessage.classList.add("hidden");

  const rows = EXPENSE_CATEGORIES.map((cat) => ({ ...cat, amount: totals.get(cat.id) || 0 }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const maxAmount = rows[0].amount;

  rows.forEach((row) => {
    const percent = Math.round((row.amount / totalExpense) * 100);
    const width = Math.max((row.amount / maxAmount) * 100, 4);

    const rowEl = document.createElement("div");
    rowEl.className = "chart-row";

    const top = document.createElement("div");
    top.className = "chart-row-top";

    const label = document.createElement("span");
    label.className = "chart-row-label";
    const dot = document.createElement("span");
    dot.className = "chart-dot";
    dot.style.background = row.color;
    label.appendChild(dot);
    label.appendChild(document.createTextNode(row.label));

    const value = document.createElement("span");
    value.className = "chart-row-value";
    value.textContent = `${formatCurrency(row.amount)} · ${percent}%`;

    top.appendChild(label);
    top.appendChild(value);

    const track = document.createElement("div");
    track.className = "chart-track";
    const fill = document.createElement("div");
    fill.className = "chart-fill";
    fill.style.width = `${width}%`;
    fill.style.background = row.color;
    track.appendChild(fill);

    rowEl.appendChild(top);
    rowEl.appendChild(track);
    categoryChartEl.appendChild(rowEl);
  });
}

const SYNC_TIMEOUT_MS = 10000;
let syncRetryNeeded = false;

function syncToCloud() {
  const ref = doc(db, "budgets", syncCode);
  syncStatusEl.textContent = "Bezig met synchroniseren…";

  let settled = false;
  const timeoutId = setTimeout(() => {
    if (settled) return;
    syncRetryNeeded = true;
    syncStatusEl.textContent = "Synchroniseren duurt lang — controleer je internetverbinding. Probeert opnieuw zodra je weer online bent.";
  }, SYNC_TIMEOUT_MS);

  setDoc(ref, { transactions, budget, accountLabels, updatedAt: Date.now() })
    .then(() => {
      settled = true;
      syncRetryNeeded = false;
      clearTimeout(timeoutId);
      syncStatusEl.textContent = "Gesynchroniseerd";
    })
    .catch((error) => {
      settled = true;
      syncRetryNeeded = true;
      clearTimeout(timeoutId);
      console.error("Synchroniseren mislukt:", error);
      syncStatusEl.textContent = "Synchroniseren mislukt (offline?) — lokaal wel opgeslagen. Probeert opnieuw zodra je weer online bent.";
    });
}

window.addEventListener("online", () => {
  if (syncRetryNeeded) {
    syncToCloud();
  }
});

function persist() {
  saveLocalTransactions(transactions);
  render();
  syncToCloud();
}

function listenToSync(code) {
  if (unsubscribeSync) {
    unsubscribeSync();
  }
  syncCodeValueEl.textContent = code;
  const ref = doc(db, "budgets", code);
  unsubscribeSync = onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.exists()) {
        transactions = snapshot.data().transactions || [];
        budget = snapshot.data().budget || {};
        accountLabels = snapshot.data().accountLabels || {};
        saveLocalTransactions(transactions);
        render();
        renderBudgetForm();
        populateAccountOptions();
      } else if (transactions.length > 0) {
        syncToCloud();
      }
      syncStatusEl.textContent = "Gesynchroniseerd";
    },
    (error) => {
      console.error("Synchroniseren mislukt:", error);
      syncStatusEl.textContent = "Synchroniseren mislukt (offline?) — lokaal wel opgeslagen";
    }
  );
}

function addTransaction(description, amount, date, type, category, account, internal) {
  transactions.push({
    id: Date.now().toString(),
    description,
    amount,
    date,
    type,
    category,
    account: account || undefined,
    internal: internal || undefined,
  });
  persist();

  const verb = type === "income" ? "bijgeschreven" : "afgeschreven";
  const suffix = internal ? " (intern)" : "";
  showToast(`✓ ${formatCurrency(amount)} ${verb}${suffix}`, type);
}

function deleteTransaction(id) {
  transactions = transactions.filter((tx) => tx.id !== id);
  persist();
}

function updateCategory(id, categoryId) {
  const tx = transactions.find((t) => t.id === id);
  if (!tx) return;
  tx.category = categoryId;
  persist();
}

function updateInternal(id, isInternal) {
  const tx = transactions.find((t) => t.id === id);
  if (!tx) return;
  tx.internal = isInternal || undefined;
  persist();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const description = descriptionInput.value.trim();
  const amount = parseFloat(amountInput.value);
  const date = dateInput.value;
  const type = typeInput.value;

  if (!description || !amount || amount <= 0 || !date) {
    return;
  }

  addTransaction(description, amount, date, type, categoryInput.value, accountInput.value, internalInput.checked);
  form.reset();
  dateInput.value = new Date().toISOString().split("T")[0];
  populateCategoryOptions(typeInput.value);
  descriptionInput.focus();
});

typeInput.addEventListener("change", () => populateCategoryOptions(typeInput.value));

clearAllButton.addEventListener("click", () => {
  if (transactions.length === 0) return;
  if (confirm("Weet je zeker dat je alle transacties wilt verwijderen?")) {
    transactions = [];
    persist();
  }
});

copySyncCodeButton.addEventListener("click", () => {
  navigator.clipboard
    .writeText(syncCode)
    .then(() => {
      const original = copySyncCodeButton.textContent;
      copySyncCodeButton.textContent = "✓";
      setTimeout(() => {
        copySyncCodeButton.textContent = original;
      }, 1500);
    })
    .catch(() => {});
});

toggleJoinButton.addEventListener("click", () => {
  syncJoinPanel.classList.toggle("hidden");
});

joinCodeButton.addEventListener("click", () => {
  const newCode = joinCodeInput.value.trim();
  if (!newCode) return;

  syncCode = newCode;
  localStorage.setItem(SYNC_CODE_KEY, syncCode);
  joinCodeInput.value = "";
  syncJoinPanel.classList.add("hidden");
  listenToSync(syncCode);
});

rotateSyncCodeButton.addEventListener("click", async () => {
  const confirmed = confirm(
    "Dit maakt een nieuwe, geheime sync-code aan met al je huidige gegevens, en verwijdert daarna de oude code. " +
    "De oude code werkt dan niet meer — koppel je andere apparaten opnieuw met de nieuwe code. Doorgaan?"
  );
  if (!confirmed) return;

  const oldCode = syncCode;
  const newCode = generateSyncCode();

  rotateSyncCodeButton.disabled = true;
  syncStatusEl.textContent = "Nieuwe code aanmaken…";

  try {
    if (unsubscribeSync) {
      unsubscribeSync();
      unsubscribeSync = null;
    }

    await setDoc(doc(db, "budgets", newCode), { transactions, budget, accountLabels, updatedAt: Date.now() });
    await deleteDoc(doc(db, "budgets", oldCode));

    syncCode = newCode;
    localStorage.setItem(SYNC_CODE_KEY, syncCode);
    listenToSync(syncCode);

    alert(`Klaar! Je nieuwe sync-code is: ${newCode}\n\nGebruik deze code om je andere apparaten opnieuw te koppelen (via "Koppelen").`);
  } catch (error) {
    console.error("Code verversen mislukt:", error);
    syncStatusEl.textContent = "Nieuwe code aanmaken mislukt — probeer het nogmaals";
  } finally {
    rotateSyncCodeButton.disabled = false;
  }
});

toggleBudgetButton.addEventListener("click", () => {
  budgetForm.classList.toggle("hidden");
});

budgetForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const newBudget = {};
  budgetForm.querySelectorAll("input[data-category-id]").forEach((input) => {
    const value = parseFloat(input.value);
    if (!isNaN(value) && value > 0) {
      newBudget[input.dataset.categoryId] = value;
    }
  });

  budget = newBudget;
  syncToCloud();
  budgetForm.classList.add("hidden");
});

importFileInput.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  importStatusEl.className = "import-status";
  importStatusEl.textContent = "Bestand wordt gelezen…";

  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array", raw: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "" });

    if (rows.length < 2) {
      throw new Error("geen transacties gevonden in dit bestand.");
    }

    const headerRow = rows[0];
    const dateCol = findColumnIndex(headerRow, ["transactiedatum", "datum"]);
    const amountCol = findColumnIndex(headerRow, ["transactiebedrag", "bedrag"]);
    const descCol = findColumnIndex(headerRow, ["omschrijving", "naam / omschrijving", "mededelingen"]);
    const accountCol = findColumnIndex(headerRow, ["rekeningnummer", "iban"]);

    if (dateCol === -1 || amountCol === -1 || descCol === -1) {
      throw new Error("kolommen 'Transactiedatum', 'Transactiebedrag' en 'Omschrijving' niet gevonden.");
    }

    if (accountCol !== -1) {
      const unknownNumbers = new Set();
      for (let i = 1; i < rows.length; i++) {
        const raw = rows[i] && rows[i][accountCol];
        const number = String(raw || "").trim();
        if (number && !accountLabels[number]) {
          unknownNumbers.add(number);
        }
      }
      unknownNumbers.forEach((number) => {
        const suggestion = Object.keys(accountLabels).length === 0 ? "Eigen rekening" : "";
        const label = window.prompt(
          `Nieuwe rekening gevonden in het bestand (${number}). Hoe wil je deze noemen? (bijv. "Eigen rekening" of "Gezamenlijk")`,
          suggestion
        );
        accountLabels[number] = label && label.trim() ? label.trim() : `Rekening ${number.slice(-4)}`;
      });
    }

    const existingIds = new Set(transactions.map((tx) => tx.id));
    let imported = 0;
    let skipped = 0;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const isoDate = excelDateToIso(row[dateCol]);
      const amountValue = parseAmount(row[amountCol]);
      const rawDescription = row[descCol];

      if (!isoDate || amountValue === null || amountValue === 0) {
        skipped++;
        continue;
      }

      const id = "imp_" + hashString(`${isoDate}|${amountValue}|${rawDescription}`);
      if (existingIds.has(id)) {
        skipped++;
        continue;
      }

      const type = amountValue >= 0 ? "income" : "expense";
      const accountNumber = accountCol !== -1 ? String(row[accountCol] || "").trim() : "";
      transactions.push({
        id,
        description: cleanImportedDescription(rawDescription),
        amount: Math.abs(amountValue),
        date: isoDate,
        type,
        category: guessCategory(rawDescription, type),
        account: accountNumber ? accountLabels[accountNumber] : undefined,
      });
      existingIds.add(id);
      imported++;
    }

    persist();
    populateAccountOptions();

    const skippedText = skipped > 0 ? `, ${skipped} overgeslagen (al aanwezig of onduidelijk)` : "";
    importStatusEl.textContent = `${imported} transactie(s) geïmporteerd${skippedText}.`;
    importStatusEl.className = imported > 0 ? "import-status success" : "import-status";
  } catch (error) {
    console.error("Import mislukt:", error);
    importStatusEl.textContent = `Import mislukt: ${error.message}`;
    importStatusEl.className = "import-status error";
  } finally {
    importFileInput.value = "";
  }
});

exportExcelButton.addEventListener("click", () => {
  if (transactions.length === 0) return;

  const rows = [...transactions]
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map((tx) => ({
      Datum: tx.date,
      Omschrijving: tx.description,
      Categorie: getCategory(tx).label,
      Rekening: tx.account || "",
      Type: tx.type === "income" ? "Inkomsten" : "Uitgaven",
      Intern: tx.internal ? "Ja" : "Nee",
      Bedrag: tx.type === "income" ? tx.amount : -tx.amount,
    }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Transacties");
  XLSX.writeFile(workbook, `budget-overzicht-${new Date().toISOString().split("T")[0]}.xlsx`);
});

dateInput.value = new Date().toISOString().split("T")[0];
populateCategoryOptions(typeInput.value);
renderBudgetForm();
populateAccountOptions();
render();
listenToSync(syncCode);
