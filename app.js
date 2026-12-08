import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// LIDHJA ME SUPABASE
const SUPABASE_URL = "https://vhjqrgmpqwbsmmjcxhje.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_5CLgHRHP-px6SHA7k3N0cA_JhUj7MnT";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);

let countries = [];
let selectedCountry = null;
let currentUser = null;

$("year").textContent = new Date().getFullYear();

function euro(value) {
    return new Intl.NumberFormat("it-IT", {
        style: "currency",
        currency: "EUR"
    }).format(value);
}

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function message(id, text, success = false) {
    const element = $(id);
    element.textContent = text;
    element.className = "msg " + (success ? "good" : "bad");
}

// ============================
// NGARKIMI I SHTETEVE
// ============================

async function loadCountries() {
    const catalog = $("catalog");

    catalog.innerHTML = '<div class="empty">Duke ngarkuar shtetet...</div>';

    const { data, error } = await supabase
        .from("countries")
        .select("id,name,flag,price,active")
        .eq("active", true)
        .order("name");

    if (error) {
        console.error(error);
        catalog.innerHTML =
            '<div class="empty">Nuk u ngarkuan shtetet. Provo përsëri më vonë.</div>';
        return;
    }

    countries = data || [];

    $("catalogCount").textContent = countries.length + " shtete";

    if (!countries.length) {
        catalog.innerHTML =
            '<div class="empty">Nuk ka shtete aktive për momentin.</div>';
        return;
    }

    catalog.innerHTML = countries.map(country => `
        <article class="card">
            <div class="country">
                ${esc(country.flag || "🌍")} ${esc(country.name)}
            </div>

            <div class="price">
                ${euro(country.price)}
                <small>EUR</small>
            </div>

            <p>Dërgo kërkesën për këtë shtet.</p>

            <button type="button" data-country="${country.id}">
                Kërko tani
            </button>
        </article>
    `).join("");

    catalog.querySelectorAll("[data-country]").forEach(button => {
        button.addEventListener("click", () => {
            openRequest(button.dataset.country);
        });
    });
}

// ============================
// KËRKESA E KLIENTIT
// ============================

function openRequest(id) {
    selectedCountry = countries.find(c => String(c.id) === String(id));

    if (!selectedCountry) return;

    $("offerId").value = selectedCountry.id;
    $("requestTitle").textContent = selectedCountry.name;
    $("requestPrice").textContent =
        "Çmimi: " + euro(selectedCountry.price);

    $("requestMsg").textContent = "";
    $("requestForm").reset();

    $("offerId").value = selectedCountry.id;
    $("requestModal").classList.add("show");
}

$("closeModal").onclick = () => {
    $("requestModal").classList.remove("show");
};

$("requestForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!selectedCountry) return;

    const button = $("submitRequest");
    button.disabled = true;
    button.textContent = "Duke dërguar...";

    const payload = {
        customer_id: null,
        country_id: selectedCountry.id,
        country_name: selectedCountry.name,
        price: selectedCountry.price,
        customer_name: $("customerName").value.trim(),
        customer_phone: $("customerPhone").value.trim(),
        customer_email: $("customerEmail").value.trim() || null,
        notes: $("customerNotes").value.trim() || null,
        status: "E re"
    };

    try {
        const { error } = await supabase
            .from("orders")
            .insert(payload);

        if (error) throw error;

        $("requestForm").reset();

        message(
            "requestMsg",
            "Kërkesa u regjistrua me sukses! Do të kontaktohesh së shpejti.",
            true
        );

    } catch (error) {
        console.error("Gabim gjatë regjistrimit:", error);

        message(
            "requestMsg",
            "Kërkesa nuk u regjistrua. Provo përsëri."
        );

    } finally {
        button.disabled = false;
        button.textContent = "Dërgo kërkesën";
    }
});

// ============================
// ADMIN
// ============================

$("adminOpen").onclick = () => {
    $("publicView").classList.add("hidden");
    $("adminView").classList.add("show");
    window.scrollTo(0, 0);
};

$("logout").onclick = async () => {
    await supabase.auth.signOut();

    currentUser = null;

    $("adminContent").classList.add("hidden");
    $("loginBox").classList.remove("hidden");
    $("adminView").classList.remove("show");
    $("publicView").classList.remove("hidden");
};

$("loginBtn").onclick = async () => {
    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    if (!email || !password) {
        message("loginMsg", "Plotëso email-in dhe fjalëkalimin.");
        return;
    }

    const button = $("loginBtn");
    button.disabled = true;

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    button.disabled = false;

    if (error) {
        message("loginMsg", "Hyrja dështoi. Kontrollo të dhënat.");
        return;
    }

    const { data: isAdmin, error: adminError } =
        await supabase.rpc("is_xploti_admin");

    if (adminError || !isAdmin) {
        await supabase.auth.signOut();
        message("loginMsg", "Nuk ke autorizim për panelin ADMIN.");
        return;
    }

    currentUser = data.user;

    $("loginBox").classList.add("hidden");
    $("adminContent").classList.remove("hidden");

    await loadAdmin();
};

document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
        const tab = button.dataset.tab;

        ["orders", "offers", "new"].forEach(name => {
            $(name + "Tab").classList.toggle("hidden", name !== tab);
        });

        document.querySelectorAll("[data-tab]").forEach(item => {
            item.classList.toggle("ghost", item !== button);
        });
    });
});

async function loadAdmin() {
    await loadOrders();
    await loadAllCountries();
}

// ============================
// POROSITË
// ============================

async function loadOrders() {
    const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        $("ordersRows").innerHTML =
            '<tr><td colspan="5">Nuk u ngarkuan porositë.</td></tr>';
        return;
    }

    const statuses = {
        "E re": "E re",
        "Kontaktuar": "Kontaktuar",
        "Në proces": "Në proces",
        "Përfunduar": "Përfunduar",
        "Anuluar": "Anuluar"
    };

    $("ordersRows").innerHTML = (data || []).map(order => `
        <tr>
            <td>
                <b>${esc(order.customer_name)}</b><br>
                <small>${order.created_at
                    ? new Date(order.created_at).toLocaleString("it-IT")
                    : ""}</small>
            </td>

            <td>${esc(order.country_name)}</td>

            <td>
                ${esc(order.customer_phone)}<br>
                ${esc(order.customer_email || "")}
            </td>

            <td>${esc(order.notes || "—")}</td>

            <td>
                <select data-status="${order.id}">
                    ${Object.entries(statuses).map(([value, label]) => `
                        <option value="${value}"
                            ${order.status === value ? "selected" : ""}>
                            ${label}
                        </option>
                    `).join("")}
                </select>
            </td>
        </tr>
    `).join("") || '<tr><td colspan="5">Nuk ka ende porosi.</td></tr>';

    $("ordersRows").querySelectorAll("[data-status]").forEach(select => {
        select.addEventListener("change", async () => {
            const { error } = await supabase
                .from("orders")
                .update({ status: select.value })
                .eq("id", select.dataset.status);

            if (error) {
                alert("Statusi nuk u ruajt.");
                console.error(error);
            }
        });
    });
}

// ============================
// MENAXHIMI I SHTETEVE
// ============================

async function loadAllCountries() {
    const { data, error } = await supabase
        .from("countries")
        .select("*")
        .order("name");

    if (error) {
        console.error(error);
        return;
    }

    $("offersRows").innerHTML = (data || []).map(country => `
        <tr>
            <td>
                <input data-name="${country.id}"
                    value="${esc(country.name)}">
            </td>

            <td>
                <input data-price="${country.id}"
                    type="number" min="0" step="0.01"
                    value="${country.price}">
            </td>

            <td>
                <input data-flag="${country.id}"
                    value="${esc(country.flag || "")}">
            </td>

            <td>
                <input data-active="${country.id}"
                    type="checkbox" ${country.active ? "checked" : ""}>
            </td>

            <td>
                <button data-save="${country.id}">Ruaj</button>
                <button class="ghost" data-delete="${country.id}">Fshi</button>
            </td>
        </tr>
    `).join("");

    $("offersRows").querySelectorAll("[data-save]").forEach(button => {
        button.onclick = () => saveCountry(button.dataset.save);
    });

    $("offersRows").querySelectorAll("[data-delete]").forEach(button => {
        button.onclick = () => deleteCountry(button.dataset.delete);
    });
}

async function saveCountry(id) {
    const name = document.querySelector(`[data-name="${id}"]`).value.trim();
    const price = Number(document.querySelector(`[data-price="${id}"]`).value);
    const flag = document.querySelector(`[data-flag="${id}"]`).value.trim();
    const active = document.querySelector(`[data-active="${id}"]`).checked;

    if (!name || !Number.isFinite(price) || price < 0) {
        alert("Kontrollo emrin dhe çmimin.");
        return;
    }

    const { error } = await supabase
        .from("countries")
        .update({ name, price, flag, active })
        .eq("id", id);

    if (error) {
        console.error(error);
        alert("Shteti nuk u ruajt.");
        return;
    }

    await loadAllCountries();
    await loadCountries();

    alert("Shteti u përditësua!");
}

async function deleteCountry(id) {
    if (!confirm("A dëshiron ta fshish këtë shtet?")) return;

    const { error } = await supabase
        .from("countries")
        .delete()
        .eq("id", id);

    if (error) {
        console.error(error);
        alert("Shteti nuk u fshi.");
        return;
    }

    await loadAllCountries();
    await loadCountries();
}

// ============================
// SHTO SHTET TË RI
// ============================

$("addOffer").onclick = async () => {
    const name = $("newCountry").value.trim();
    const price = Number($("newPrice").value);

    if (!name || !Number.isFinite(price) || price < 0) {
        message("offerMsg", "Plotëso shtetin dhe çmimin.");
        return;
    }

    const { error } = await supabase
        .from("countries")
        .insert({
            name,
            price,
            flag: "🌍",
            active: true
        });

    if (error) {
    console.error("Gabimi Supabase:", error);
    message("offerMsg", "Gabim: " + error.message);
    return;
}

    $("newCountry").value = "";
    $("newPrice").value = "";
    $("newDescription").value = "";

    message("offerMsg", "Shteti u shtua me sukses!", true);

    await loadAllCountries();
    await loadCountries();
};

// ============================
// NISJA E PROGRAMIT
// ============================

loadCountries();
