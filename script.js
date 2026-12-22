
/* =====================================
   KASKITA - FINANCIAL MANAGEMENT
   ===================================== */

const DB_KEY = "kaskita_database_v2";

const $ = id => document.getElementById(id);

const formatRupiah = value =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

const currentMonth = () => today().slice(0, 7);

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function defaultDatabase() {
  return {
    transactions: [],
    members: [],
    payments: {},
    settings: {
      name: "Kas Bersama",
      fee: 50000,
      period: "Bulanan",
      due: 10
    }
  };
}

function loadDatabase() {
  try {
    const saved = localStorage.getItem(DB_KEY);

    if (!saved) return defaultDatabase();

    const parsed = JSON.parse(saved);

    if (
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.members) ||
      !parsed.settings
    ) {
      return defaultDatabase();
    }

    return {
      ...defaultDatabase(),
      ...parsed,
      payments: parsed.payments || {},
      settings: {
        ...defaultDatabase().settings,
        ...parsed.settings
      }
    };
  } catch (error) {
    console.error("Database tidak dapat dibaca:", error);
    return defaultDatabase();
  }
}

let db = loadDatabase();

function saveDatabase() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    return true;
  } catch (error) {
    showToast("Gagal menyimpan data. Periksa penyimpanan browser.");
    return false;
  }
}

/* =====================================
   NOTIFIKASI
   ===================================== */

let toastTimer;

function showToast(message) {
  const toast = $("toast");

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}

/* =====================================
   NAVIGASI
   ===================================== */

const pageNames = {
  dashboard: "Dashboard",
  transactions: "Transaksi Kas",
  members: "Data Anggota",
  payments: "Pembayaran Iuran",
  reports: "Laporan Keuangan",
  settings: "Pengaturan"
};

function showPage(page) {
  if (!pageNames[page]) return;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  $(page).classList.add("active");

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  $("pageTitle").textContent = pageNames[page];
  $("breadcrumb").textContent = pageNames[page].toUpperCase();

  $("sidebar").classList.remove("show");

  renderAll();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

$("menuToggle").addEventListener("click", () => {
  $("sidebar").classList.toggle("show");
});

/* =====================================
   TANGGAL
   ===================================== */

function initializeDate() {
  const date = new Date();

  $("currentDate").textContent =
    date.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  $("todayBadge").textContent =
    date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  $("paymentMonth").value = currentMonth();
}

/* =====================================
   PERHITUNGAN KEUANGAN
   ===================================== */

function totalTransaction(type) {
  return db.transactions
    .filter(item => item.type === type)
    .reduce((sum, item) => sum + Number(item.amount), 0);
}

function getBalance() {
  return totalTransaction("income") -
    totalTransaction("expense");
}

function activeMembers() {
  return db.members.filter(member =>
    member.status === "Aktif"
  );
}

function paymentKey(memberId, month) {
  return `${month}_${memberId}`;
}

function isPaid(memberId, month) {
  return Boolean(
    db.payments[paymentKey(memberId, month)]
  );
}

function getPaidCount(month) {
  return activeMembers().filter(member =>
    isPaid(member.id, month)
  ).length;
}

/* =====================================
   DASHBOARD
   ===================================== */

function renderDashboard() {
  const income = totalTransaction("income");
  const expense = totalTransaction("expense");
  const balance = getBalance();

  $("totalBalance").textContent = formatRupiah(balance);
  $("totalIncome").textContent = formatRupiah(income);
  $("totalExpense").textContent = formatRupiah(expense);

  $("totalMembers").textContent =
    activeMembers().length;

  const month = currentMonth();
  const paid = getPaidCount(month);
  const total = activeMembers().length;

  $("paymentProgress").textContent =
    `${paid}/${total}`;

  $("infoName").textContent = db.settings.name;
  $("infoFee").textContent =
    formatRupiah(db.settings.fee);

  $("infoPeriod").textContent =
    db.settings.period;

  $("infoDue").textContent =
    `Tanggal ${db.settings.due}`;

  renderRecentTransactions();
  renderChart();
}

/* =====================================
   TRANSAKSI TERBARU
   ===================================== */

function sortedTransactions() {
  return [...db.transactions].sort((a, b) => {
    return b.date.localeCompare(a.date) ||
      Number(b.createdAt || 0) -
      Number(a.createdAt || 0);
  });
}

function renderRecentTransactions() {
  const transactions = sortedTransactions().slice(0, 5);

  if (!transactions.length) {
    $("recentTransactions").innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            Belum ada transaksi. Mulai catat pemasukan atau pengeluaran kas.
          </div>
        </td>
      </tr>
    `;
    return;
  }

  $("recentTransactions").innerHTML =
    transactions.map(item => `
      <tr>
        <td>${escapeHTML(item.date)}</td>
        <td>${escapeHTML(item.description)}</td>
        <td>${escapeHTML(item.category)}</td>
        <td>
          <span class="tag ${item.type === "expense" ? "tag-expense" : ""}">
            ${item.type === "income" ? "Pemasukan" : "Pengeluaran"}
          </span>
        </td>
        <td class="${item.type === "income" ? "amount-income" : "amount-expense"}">
          ${item.type === "income" ? "+" : "-"}${formatRupiah(item.amount)}
        </td>
      </tr>
    `).join("");
}

/* =====================================
   GRAFIK KEUANGAN
   ===================================== */

function renderChart() {
  const chart = $("financeChart");

  const months = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);

    const key =
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    months.push({
      key,
      label: date.toLocaleDateString("id-ID", {
        month: "short"
      })
    });
  }

  const values = months.map(month => {
    const income = db.transactions
      .filter(t =>
        t.type === "income" &&
        t.date.startsWith(month.key)
      )
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const expense = db.transactions
      .filter(t =>
        t.type === "expense" &&
        t.date.startsWith(month.key)
      )
      .reduce((sum, t) => sum + Number(t.amount), 0);

    return {
      ...month,
      income,
      expense
    };
  });

  const max = Math.max(
    ...values.flatMap(v => [v.income, v.expense]),
    1
  );

  chart.innerHTML = values.map(item => {
    const incomeHeight = Math.max(
      item.income ? 5 : 0,
      item.income / max * 125
    );

    const expenseHeight = Math.max(
      item.expense ? 5 : 0,
      item.expense / max * 125
    );

    return `
      <div class="chart-month">
        <div
          class="chart-bar chart-income"
          style="height:${incomeHeight}px"
          title="Pemasukan: ${formatRupiah(item.income)}">
        </div>

        <div
          class="chart-bar chart-expense"
          style="height:${expenseHeight}px"
          title="Pengeluaran: ${formatRupiah(item.expense)}">
        </div>

        <small>${escapeHTML(item.label)}</small>
      </div>
    `;
  }).join("");
}

/* =====================================
   MODAL
   ===================================== */

function openModal(id) {
  $(id).classList.add("show");
}

function closeModal(id) {
  $(id).classList.remove("show");
}

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      closeModal(modal.id);
    }
  });
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    document.querySelectorAll(".modal").forEach(modal => {
      closeModal(modal.id);
    });
  }
});

/* =====================================
   TAMBAH / EDIT TRANSAKSI
   ===================================== */

function openTransaction(item = null) {
  $("transactionForm").reset();

  $("transactionId").value = item?.id || "";
  $("transactionType").value = item?.type || "income";
  $("transactionDescription").value =
    item?.description || "";

  $("transactionCategory").value =
    item?.category || "Iuran anggota";

  $("transactionAmount").value =
    item?.amount || "";

  $("transactionDate").value =
    item?.date || today();

  $("transactionModalTitle").textContent =
    item ? "Edit Transaksi" : "Tambah Transaksi";

  openModal("transactionModal");
}

$("addTransactionButton").addEventListener("click", () => {
  openTransaction();
});

$("addTransactionButton2").addEventListener("click", () => {
  openTransaction();
});

$("transactionForm").addEventListener("submit", event => {
  event.preventDefault();

  const id = $("transactionId").value;
  const amount = Number($("transactionAmount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Nominal transaksi tidak valid.");
    return;
  }

  const item = {
    id: id || crypto.randomUUID(),
    type: $("transactionType").value,
    description: $("transactionDescription").value.trim(),
    category: $("transactionCategory").value,
    amount,
    date: $("transactionDate").value,
    createdAt: Date.now()
  };

  if (!item.description || !item.date) {
    showToast("Lengkapi semua informasi transaksi.");
    return;
  }

  if (id) {
    const index = db.transactions.findIndex(t => t.id === id);

    if (index !== -1) {
      db.transactions[index] = {
        ...db.transactions[index],
        ...item
      };
    }
  } else {
    db.transactions.push(item);
  }

  if (!saveDatabase()) return;

  closeModal("transactionModal");
  renderAll();

  showToast(
    id
      ? "Transaksi berhasil diperbarui."
      : "Transaksi berhasil ditambahkan."
  );
});

function editTransaction(id) {
  const item = db.transactions.find(t => t.id === id);

  if (item) openTransaction(item);
}

function deleteTransaction(id) {
  const confirmed = confirm(
    "Apakah kamu yakin ingin menghapus transaksi ini?"
  );

  if (!confirmed) return;

  db.transactions = db.transactions.filter(
    item => item.id !== id
  );

  if (!saveDatabase()) return;

  renderAll();
  showToast("Transaksi berhasil dihapus.");
}

/* =====================================
   DAFTAR TRANSAKSI
   ===================================== */

function renderTransactions() {
  const keyword = $("transactionSearch").value
    .trim().toLowerCase();

  const filter = $("transactionFilter").value;

  const items = sortedTransactions().filter(item => {
    const matchKeyword =
      item.description.toLowerCase().includes(keyword) ||
      item.category.toLowerCase().includes(keyword);

    const matchType =
      filter === "all" || item.type === filter;

    return matchKeyword && matchType;
  });

  if (!items.length) {
    $("transactionTable").innerHTML = `
      <tr><td colspan="6">
        <div class="empty-state">Transaksi tidak ditemukan.</div>
      </td></tr>
    `;
    return;
  }

  $("transactionTable").innerHTML = items.map(item => `
    <tr>
      <td>${escapeHTML(item.date)}</td>
      <td>${escapeHTML(item.description)}</td>
      <td>${escapeHTML(item.category)}</td>
      <td>
        <span class="tag ${item.type === "expense" ? "tag-expense" : ""}">
          ${item.type === "income" ? "Masuk" : "Keluar"}
        </span>
      </td>
      <td class="${item.type === "income" ? "amount-income" : "amount-expense"}">
        ${formatRupiah(item.amount)}
      </td>
      <td>
        <button class="action-btn edit-btn"
          data-action="edit-transaction"
          data-id="${escapeHTML(item.id)}">Edit</button>
        <button class="action-btn delete-btn"
          data-action="delete-transaction"
          data-id="${escapeHTML(item.id)}">Hapus</button>
      </td>
    </tr>
  `).join("");
}

$("transactionSearch").addEventListener("input", renderTransactions);
$("transactionFilter").addEventListener("change", renderTransactions);

/* =====================================
   MANAJEMEN ANGGOTA
   ===================================== */

function openMember(member = null) {
  $("memberForm").reset();

  $("memberId").value = member?.id || "";
  $("memberName").value = member?.name || "";
  $("memberPhone").value = member?.phone || "";
  $("memberStatus").value = member?.status || "Aktif";

  $("memberModalTitle").textContent =
    member ? "Edit Anggota" : "Tambah Anggota";

  openModal("memberModal");
}

$("addMemberButton").addEventListener("click", () => {
  openMember();
});

$("memberForm").addEventListener("submit", event => {
  event.preventDefault();

  const id = $("memberId").value;

  const member = {
    id: id || crypto.randomUUID(),
    name: $("memberName").value.trim(),
    phone: $("memberPhone").value.trim(),
    status: $("memberStatus").value,
    joined: id
      ? db.members.find(m => m.id === id)?.joined || today()
      : today()
  };

  if (!member.name) {
    showToast("Nama anggota wajib diisi.");
    return;
  }

  if (id) {
    db.members = db.members.map(m =>
      m.id === id ? member : m
    );
  } else {
    db.members.push(member);
  }

  if (!saveDatabase()) return;

  closeModal("memberModal");
  renderAll();

  showToast(
    id
      ? "Data anggota diperbarui."
      : "Anggota berhasil ditambahkan."
  );
});

function editMember(id) {
  const member = db.members.find(m => m.id === id);

  if (member) openMember(member);
}

function deleteMember(id) {
  const member = db.members.find(m => m.id === id);

  if (!member) return;

  if (!confirm(`Hapus anggota ${member.name}?`)) return;

  db.members = db.members.filter(m => m.id !== id);

  // Hapus catatan pembayaran anggota yang dihapus.
  Object.keys(db.payments).forEach(key => {
    if (key.endsWith("_" + id)) {
      delete db.payments[key];
    }
  });

  if (!saveDatabase()) return;

  renderAll();
  showToast("Anggota berhasil dihapus.");
}

function renderMembers() {
  const keyword = $("memberSearch").value
    .trim().toLowerCase();

  const members = db.members.filter(member =>
    member.name.toLowerCase().includes(keyword)
  );

  if (!members.length) {
    $("memberTable").innerHTML = `
      <tr><td colspan="5">
        <div class="empty-state">Belum ada anggota terdaftar.</div>
      </td></tr>
    `;
    return;
  }

  $("memberTable").innerHTML = members.map(member => `
    <tr>
      <td><strong>${escapeHTML(member.name)}</strong></td>
      <td>${escapeHTML(member.phone || "-")}</td>
      <td>
        <span class="tag ${member.status === "Aktif" ? "" : "tag-unpaid"}">
          ${escapeHTML(member.status)}
        </span>
      </td>
      <td>${escapeHTML(member.joined || "-")}</td>
      <td>
        <button class="action-btn edit-btn"
          data-action="edit-member"
          data-id="${escapeHTML(member.id)}">Edit</button>
        <button class="action-btn delete-btn"
          data-action="delete-member"
          data-id="${escapeHTML(member.id)}">Hapus</button>
      </td>
    </tr>
  `).join("");
}

$("memberSearch").addEventListener("input", renderMembers);

/* =====================================
   PEMBAYARAN IURAN
   ===================================== */

function renderPayments() {
  const month = $("paymentMonth").value || currentMonth();

  const members = activeMembers();

  const paidMembers = members.filter(member =>
    isPaid(member.id, month)
  );

  const unpaidMembers = members.filter(member =>
    !isPaid(member.id, month)
  );

  $("paidTotal").textContent = paidMembers.length;
  $("unpaidTotal").textContent = unpaidMembers.length;

  if (!members.length) {
    $("paymentTable").innerHTML = `
      <tr><td colspan="4">
        <div class="empty-state">Tambahkan anggota aktif terlebih dahulu.</div>
      </td></tr>
    `;
    return;
  }

  $("paymentTable").innerHTML = members.map(member => {
    const paid = isPaid(member.id, month);

    return `
      <tr>
        <td><strong>${escapeHTML(member.name)}</strong></td>
        <td>${formatRupiah(db.settings.fee)}</td>
        <td>
          <span class="tag ${paid ? "" : "tag-unpaid"}">
            ${paid ? "Lunas" : "Belum Bayar"}
          </span>
        </td>
        <td>
          <button class="button ${paid ? "button-light" : "button-primary"}"
            data-action="toggle-payment"
            data-id="${escapeHTML(member.id)}"
            style="padding:8px 11px;font-size:10px">
            ${paid ? "Batalkan" : "Tandai Lunas"}
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

$("paymentMonth").addEventListener("change", renderPayments);

function togglePayment(memberId) {
  const month = $("paymentMonth").value || currentMonth();
  const key = paymentKey(memberId, month);

  const member = db.members.find(m =>
    m.id === memberId
  );

  if (!member) return;

  if (db.payments[key]) {
    if (!confirm(
      `Batalkan status pembayaran ${member.name}? Transaksi iuran terkait juga akan disesuaikan.`
    )) return;

    delete db.payments[key];

    // Cari transaksi iuran yang terhubung dengan pembayaran.
    db.transactions = db.transactions.filter(t =>
      t.paymentKey !== key
    );

    if (!saveDatabase()) return;

    renderAll();
    showToast("Pembayaran berhasil dibatalkan.");
    return;
  }

  if (Number(db.settings.fee) <= 0) {
    showToast("Atur nominal iuran terlebih dahulu.");
    return;
  }

  const paymentId = crypto.randomUUID();

  db.payments[key] = {
    paid: true,
    transactionId: paymentId,
    paidAt: today()
  };

  db.transactions.push({
    id: paymentId,
    type: "income",
    description: `Iuran ${member.name} - ${month}`,
    category: "Iuran anggota",
    amount: Number(db.settings.fee),
    date: today(),
    createdAt: Date.now(),
    paymentKey: key
  });

  if (!saveDatabase()) return;

  renderAll();
  showToast("Pembayaran berhasil dicatat.");
}

/* =====================================
   LAPORAN KEUANGAN
   ===================================== */

function renderReports() {
  const income = totalTransaction("income");
  const expense = totalTransaction("expense");

  $("reportIncome").textContent = formatRupiah(income);
  $("reportExpense").textContent = formatRupiah(expense);
  $("reportBalance").textContent =
    formatRupiah(income - expense);

  const items = sortedTransactions();

  if (!items.length) {
    $("reportTable").innerHTML = `
      <tr><td colspan="4">
        <div class="empty-state">Belum ada data laporan.</div>
      </td></tr>
    `;
    return;
  }

  $("reportTable").innerHTML = items.map(item => `
    <tr>
      <td>${escapeHTML(item.date)}</td>
      <td>${escapeHTML(item.description)}</td>
      <td>
        <span class="tag ${item.type === "expense" ? "tag-expense" : ""}">
          ${item.type === "income" ? "Pemasukan" : "Pengeluaran"}
        </span>
      </td>
      <td class="${item.type === "income" ? "amount-income" : "amount-expense"}">
        ${formatRupiah(item.amount)}
      </td>
    </tr>
  `).join("");
}

/* =====================================
   PENGATURAN
   ===================================== */

function renderSettings() {
  $("settingName").value = db.settings.name;
  $("settingFee").value = db.settings.fee;
  $("settingPeriod").value = db.settings.period;
  $("settingDue").value = db.settings.due;
}

$("settingsForm").addEventListener("submit", event => {
  event.preventDefault();

  const fee = Number($("settingFee").value);
  const due = Number($("settingDue").value);

  if (!Number.isFinite(fee) || fee < 0) {
    showToast("Nominal iuran tidak valid.");
    return;
  }

  if (!Number.isInteger(due) || due < 1 || due > 31) {
    showToast("Tanggal jatuh tempo harus 1 sampai 31.");
    return;
  }

  db.settings = {
    name: $("settingName").value.trim(),
    fee,
    period: $("settingPeriod").value,
    due
  };

  if (!db.settings.name) {
    showToast("Nama kas tidak boleh kosong.");
    return;
  }

  if (!saveDatabase()) return;

  renderAll();
  showToast("Pengaturan berhasil disimpan.");
});

/* =====================================
   EXPORT CSV
   ===================================== */

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCSV() {
  const rows = [
    ["Tanggal", "Keterangan", "Kategori", "Jenis", "Nominal"],
    ...sortedTransactions().map(item => [
      item.date,
      item.description,
      item.category,
      item.type === "income" ? "Pemasukan" : "Pengeluaran",
      item.amount
    ])
  ];

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value =>
      `"${String(value).replace(/"/g, '""')}"`
    ).join(";")
  ).join("\r\n");

  downloadFile(
    csv,
    `laporan-kas-${today()}.csv`,
    "text/csv;charset=utf-8"
  );

  showToast("Laporan berhasil diunduh.");
}

$("exportButton").addEventListener("click", exportCSV);
$("reportExport").addEventListener("click", exportCSV);

/* =====================================
   BACKUP JSON
   ===================================== */

$("backupButton").addEventListener("click", () => {
  const backup = {
    ...db,
    backupDate: new Date().toISOString(),
    application: "KasKita"
  };

  downloadFile(
    JSON.stringify(backup, null, 2),
    `backup-kaskita-${today()}.json`,
    "application/json"
  );

  showToast("Backup berhasil dibuat.");
});

/* =====================================
   RESTORE BACKUP
   ===================================== */

$("restoreFile").addEventListener("change", event => {
  const file = event.target.files[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const restored = JSON.parse(reader.result);

      if (
        !Array.isArray(restored.transactions) ||
        !Array.isArray(restored.members) ||
        !restored.settings ||
        typeof restored.settings !== "object" ||
        !restored.payments ||
        typeof restored.payments !== "object"
      ) {
        throw new Error("Format backup tidak sesuai.");
      }

      if (!confirm(
        "Import backup akan mengganti semua data saat ini. Lanjutkan?"
      )) return;

      db = {
        transactions: restored.transactions,
        members: restored.members,
        payments: restored.payments,
        settings: {
          ...defaultDatabase().settings,
          ...restored.settings
        }
      };

      if (!saveDatabase()) return;

      renderAll();
      showToast("Backup berhasil dipulihkan.");

    } catch (error) {
      showToast("File backup tidak valid.");
    } finally {
      event.target.value = "";
    }
  };

  reader.readAsText(file);
});

/* =====================================
   EVENT DELEGATION
   ===================================== */

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");

  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  switch (action) {
    case "edit-transaction":
      editTransaction(id);
      break;

    case "delete-transaction":
      deleteTransaction(id);
      break;

    case "edit-member":
      editMember(id);
      break;

    case "delete-member":
      deleteMember(id);
      break;

    case "toggle-payment":
      togglePayment(id);
      break;
  }
});

/* =====================================
   RENDER SEMUA KOMPONEN
   ===================================== */

function renderAll() {
  renderDashboard();
  renderTransactions();
  renderMembers();
  renderPayments();
  renderReports();
  renderSettings();
}

/* =====================================
   INISIALISASI APLIKASI
   ===================================== */

function initializeApp() {
  initializeDate();
  renderAll();

  console.log("KasKita berhasil dijalankan.");
}

initializeApp();
