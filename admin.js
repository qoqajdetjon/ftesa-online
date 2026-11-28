const searchInput = document.getElementById("search");
const rowsBody = document.getElementById("rows");
const statusEl = document.getElementById("status");
const totalResponses = document.getElementById("total-responses");
const totalGuests = document.getElementById("total-guests");

let allRsvps = [];

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function filteredRsvps() {
  const query = searchInput.value.trim().toLowerCase();
  if (!query) return allRsvps;
  return allRsvps.filter(
    (r) =>
      r.name.toLowerCase().includes(query) ||
      (r.note || "").toLowerCase().includes(query)
  );
}

function render() {
  const rows = filteredRsvps();

  totalResponses.textContent = allRsvps.length;
  totalGuests.textContent = allRsvps.reduce((sum, r) => sum + r.guests, 0);

  if (rows.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.className = "empty";
    td.textContent = allRsvps.length === 0 ? "Nuk ka konfirmime ende." : "Asnjë rezultat.";
    tr.appendChild(td);
    rowsBody.replaceChildren(tr);
    return;
  }

  const trs = rows.map((r, i) => {
    const tr = document.createElement("tr");
    const cells = [
      String(i + 1),
      r.name,
      String(r.guests),
      r.note || "—",
      formatDate(r.createdAt),
    ];
    cells.forEach((text, index) => {
      const td = document.createElement("td");
      td.textContent = text;
      if (index === 2) td.className = "num";
      tr.appendChild(td);
    });
    const actionTd = document.createElement("td");
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-delete";
    deleteBtn.textContent = "Fshi";
    deleteBtn.addEventListener("click", () => deleteRsvp(r));
    actionTd.appendChild(deleteBtn);
    tr.appendChild(actionTd);
    return tr;
  });
  rowsBody.replaceChildren(...trs);
}

async function deleteRsvp(rsvp) {
  if (!confirm(`Të fshihet rezervimi i ${rsvp.name} (${rsvp.guests} persona)?`)) return;
  try {
    const res = await fetch(`/api/rsvp/${encodeURIComponent(rsvp.id)}`, {
      method: "DELETE",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Gabim ${res.status}`);
    statusEl.textContent = "Rezervimi u fshi.";
    await load();
  } catch (err) {
    statusEl.textContent = `Nuk u fshi rezervimi (${err.message}).`;
  }
}

async function load() {
  statusEl.textContent = "Duke ngarkuar...";
  try {
    const res = await fetch("/api/rsvp", { cache: "no-store" });
    if (!res.ok) throw new Error(`Gabim ${res.status}`);
    allRsvps = (await res.json()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    statusEl.textContent = "";
    render();
  } catch (err) {
    statusEl.textContent = `Nuk u ngarkuan konfirmimet (${err.message}).`;
  }
}

function toCsv(rows) {
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const header = ["Emri", "Persona", "Shënim", "Data"];
  const lines = rows.map((r) => [r.name, r.guests, r.note, formatDate(r.createdAt)].map(escape).join(","));
  // BOM që Excel ta lexojë saktë karakteret shqipe
  return "\uFEFF" + [header.map(escape).join(","), ...lines].join("\r\n");
}

function exportCsv() {
  const blob = new Blob([toCsv(allRsvps)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "konfirmimet.csv";
  link.click();
  URL.revokeObjectURL(url);
}

searchInput.addEventListener("input", render);
document.getElementById("refresh").addEventListener("click", load);
document.getElementById("export").addEventListener("click", exportCsv);

load();
