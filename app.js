import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// KETO DY VLERAT JANE PUBLIKE (anon/publishable key). MOS VENDOS service_role KEY KETU.
const SUPABASE_URL = "https://vhjqrgmpqwbsmmjcxhje.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_5CLgHRHP-px6SHA7k3N0cA_JhUj7MnT";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
let countries = [];
let isAdmin = false;

function money(value) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(Number(value || 0));
}
function message(id, text, error = false) {
  const el = $(id); el.textContent = text; el.classList.toggle("error", error);
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

async function loadCountries() {
  const { data, error } = await supabase.from("countries").select("id,name,flag,price,active").eq("active", true).order("name");
  if (error) {
    $("countryGrid").innerHTML = `<div class="empty">Nuk u ngarkuan ofertat. Kontrollo konfigurimin e Supabase.</div>`;
    $("countrySelect").innerHTML = `<option value="">Gabim gjatë ngarkimit</option>`;
    console.error(error); return;
  }
  countries = data || [];
  $("countryGrid").innerHTML = countries.length ? countries.map(c => `
    <article class="country-card"><span class="flag">${escapeHtml(c.flag || "🌐")}</span>
      <div class="country-info"><strong>${escapeHtml(c.name)}</strong><small>Ofertë aktive</small></div>
      <span class="price">${money(c.price)}</span></article>`).join("") : `<div class="empty">Nuk ka ende oferta aktive.</div>`;
  $("countrySelect").innerHTML = `<option value="">Zgjidh shtetin</option>` + countries.map(c =>
    `<option value="${c.id}">${escapeHtml(c.flag || "🌐")} ${escapeHtml(c.name)} — ${money(c.price)}</option>`).join("");
  updateSelectedPrice();
}
function updateSelectedPrice() {
  const c = countries.find(x => String(x.id) === $("countrySelect").value);
  $("selectedPrice").textContent = c ? `Çmimi i ofertës: ${money(c.price)}` : "Zgjidh një shtet për të parë çmimin.";
}

$("countrySelect").addEventListener("change", updateSelectedPrice);
$("orderForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const country = countries.find(x => String(x.id) === $("countrySelect").value);
  if (!country) return message("orderMessage", "Zgjidh një shtet.", true);
  const button = $("submitOrder"); button.disabled = true; button.textContent = "Duke dërguar...";
  message("orderMessage", "");
  const payload = {
    customer_id: null,
    country_id: country.id,
    country_name: country.name,
    price: country.price,
    customer_name: $("customerName").value.trim(),
    customer_phone: $("customerPhone").value.trim(),
    customer_email: $("customerEmail").value.trim() || null,
    notes: $("orderNotes").value.trim() || null,
    status: "E re"
  };
  const { error } = await supabase.from("orders").insert(payload);
  button.disabled = false; button.innerHTML = 'Dërgo kërkesën <span>→</span>';
  if (error) {
    console.error(error);
    message("orderMessage", "Kërkesa nuk u dërgua. Provo përsëri ose kontakto administratorin.", true);
  } else {
    $("orderForm").reset(); updateSelectedPrice();
    message("orderMessage", "Kërkesa u dërgua me sukses! Do të kontaktohesh së shpejti.");
  }
});

function showAdmin() {
  $("adminModal").hidden = false;
  document.body.style.overflow = "hidden";
}
function hideAdmin() {
  $("adminModal").hidden = true;
  document.body.style.overflow = "";
}
$("openAdmin").addEventListener("click", showAdmin);
$("closeAdmin").addEventListener("click", hideAdmin);
$("adminModal").addEventListener("click", e => { if (e.target === $("adminModal")) hideAdmin(); });

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); message("loginMessage", "Po verifikohet...");
  const { error } = await supabase.auth.signInWithPassword({
    email: $("adminEmail").value.trim(), password: $("adminPassword").value
  });
  if (error) return message("loginMessage", "Hyrja dështoi. Kontrollo emailin dhe fjalëkalimin.", true);
  const { data, error: roleError } = await supabase.rpc("is_xploti_admin");
  if (roleError || data !== true) {
    await supabase.auth.signOut();
    return message("loginMessage", "Ky përdorues nuk ka të drejta administratori.", true);
  }
  isAdmin = true;
  $("adminLoginView").hidden = true; $("adminDashboard").hidden = false;
  await Promise.all([loadAdminOrders(), loadAdminCountries()]);
});
$("logoutBtn").addEventListener("click", async () => {
  await supabase.auth.signOut(); isAdmin = false;
  $("adminDashboard").hidden = true; $("adminLoginView").hidden = false;
  $("adminPassword").value = ""; message("loginMessage", "U çkyçe me sukses.");
});

document.querySelectorAll(".tab").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === btn));
  document.querySelectorAll(".tab-content").forEach(p => p.hidden = p.id !== btn.dataset.tab);
}));

async function loadAdminOrders() {
  const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) { $("ordersBody").innerHTML = `<tr><td colspan="6">Gabim gjatë ngarkimit të porosive.</td></tr>`; return; }
  const statuses = ["E re", "U kontaktua", "Në proces", "Përfunduar", "Anuluar"];
  $("ordersBody").innerHTML = (data || []).length ? data.map(o => `
    <tr><td>${new Date(o.created_at).toLocaleString("it-IT")}</td>
    <td>${escapeHtml(o.customer_name || "—")}</td><td>${escapeHtml(o.customer_phone || "—")}<br>${escapeHtml(o.customer_email || "")}</td>
    <td>${escapeHtml(o.country_name || "—")}</td><td>${money(o.price)}</td>
    <td><select class="status-select" data-order="${o.id}">${statuses.map(s => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("") : `<tr><td colspan="6">Nuk ka ende porosi.</td></tr>`;
  document.querySelectorAll("[data-order]").forEach(sel => sel.addEventListener("change", async () => {
    const { error } = await supabase.from("orders").update({status: sel.value}).eq("id", sel.dataset.order);
    message("adminMessage", error ? "Statusi nuk u ndryshua." : "Statusi u përditësua.", !!error);
  }));
}

async function loadAdminCountries() {
  const { data, error } = await supabase.from("countries").select("*").order("name");
  if (error) { $("countriesBody").innerHTML = `<tr><td colspan="4">Gabim gjatë ngarkimit.</td></tr>`; return; }
  $("countriesBody").innerHTML = (data || []).map(c => `<tr>
    <td>${escapeHtml(c.flag || "🌐")} ${escapeHtml(c.name)}</td><td>${money(c.price)}</td>
    <td class="${c.active ? "status-pill" : "status-off"}">${c.active ? "Aktiv" : "Joaktiv"}</td>
    <td><button class="small-btn" data-edit="${c.id}">Ndrysho</button><button class="small-btn danger" data-delete="${c.id}">Fshi</button></td></tr>`).join("") || `<tr><td colspan="4">Nuk ka shtete të regjistruara.</td></tr>`;
  document.querySelectorAll("[data-edit]").forEach(btn => btn.addEventListener("click", () => {
    const c = data.find(x => String(x.id) === btn.dataset.edit);
    $("editCountryId").value = c.id; $("editCountryName").value = c.name;
    $("editCountryFlag").value = c.flag || ""; $("editCountryPrice").value = c.price;
    $("editCountryActive").checked = c.active; $("editCountryName").focus();
  }));
  document.querySelectorAll("[data-delete]").forEach(btn => btn.addEventListener("click", async () => {
    if (!confirm("A dëshiron ta fshish këtë shtet?")) return;
    const { error } = await supabase.from("countries").delete().eq("id", btn.dataset.delete);
    message("adminMessage", error ? "Nuk u fshi. Mund të ketë porosi të lidhura me këtë shtet." : "Shteti u fshi.", !!error);
    if (!error) { await loadAdminCountries(); await loadCountries(); }
  }));
}
function clearCountryEditor() {
  $("countryForm").reset(); $("editCountryId").value = ""; $("editCountryActive").checked = true;
}
$("cancelEdit").addEventListener("click", clearCountryEditor);
$("countryForm").addEventListener("submit", async e => {
  e.preventDefault();
  const id = $("editCountryId").value;
  const row = {name: $("editCountryName").value.trim(), flag: $("editCountryFlag").value.trim() || null,
    price: Number($("editCountryPrice").value), active: $("editCountryActive").checked};
  const query = id ? supabase.from("countries").update(row).eq("id", id) : supabase.from("countries").insert(row);
  const { error } = await query;
  message("adminMessage", error ? "Nuk u ruajt. Kontrollo të dhënat dhe lidhjen." : "Shteti u ruajt me sukses.", !!error);
  if (!error) { clearCountryEditor(); await loadAdminCountries(); await loadCountries(); }
});

loadCountries();
supabase.auth.getSession().then(async ({data}) => {
  if (data.session) {
    const {data: admin} = await supabase.rpc("is_xploti_admin");
    if (admin === true) {
      isAdmin = true; $("adminLoginView").hidden = true; $("adminDashboard").hidden = false;
      await Promise.all([loadAdminOrders(), loadAdminCountries()]);
    }
  }
});
