
// ==========================================
// UPPA FX - CURRENCY INTELLIGENCE
// ==========================================

const amountInput = document.getElementById("jumlah");
const asalSelect = document.getElementById("asal");
const tujuanSelect = document.getElementById("tujuan");

const hasilElement = document.getElementById("hasil");
const detailElement = document.getElementById("detail");
const rateText = document.getElementById("rateText");
const updatedElement = document.getElementById("updated");
const errorElement = document.getElementById("error");

const baseBadge = document.getElementById("baseBadge");

const chartRate = document.getElementById("chartRate");
const chartPair = document.getElementById("chartPair");

const popularList = document.getElementById("popularList");

// ==========================================
// VARIABEL KURS
// ==========================================

let ratesData = {};
let currentBase = "";
let nextUpdateTime = null;

let refreshTimer = null;
let countdownTimer = null;

// ==========================================
// FORMAT ANGKA
// ==========================================

function formatNumber(number, currency) {

    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: currency,
        maximumFractionDigits: 2
    }).format(number);

}


// ==========================================
// MENGAMBIL DATA KURS
// ==========================================

async function loadRates(base, force = false) {

    base = base.toUpperCase();

    try {

        if (!force && currentBase === base && Object.keys(ratesData).length > 0) {
            calculateConversion();
            return;
        }

        updatedElement.textContent = "Mengambil data kurs...";

        hasilElement.textContent = "Menghitung...";
        detailElement.textContent = "Menunggu data kurs...";

        errorElement.textContent = "";

        const response = await fetch(
            `/api/rates/${encodeURIComponent(base)}`,
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Gagal mengambil data kurs dari server.");
        }

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || "Data kurs tidak tersedia.");
        }

        if (!data.rates || !data.rates[base]) {
            throw new Error("Format data kurs tidak valid.");
        }

        // Menyimpan kurs
        ratesData = data.rates;
        currentBase = base;

        // Informasi pembaruan API
        nextUpdateTime = data.next_update
            ? Number(data.next_update) * 1000
            : null;

        baseBadge.textContent = base;

        // Menampilkan waktu pembaruan
        if (data.last_update) {
            updatedElement.textContent =
                "Update: " + data.last_update;
        } else {
            updatedElement.textContent = "Kurs berhasil diperbarui";
        }

        // Menghitung konversi
        calculateConversion();

        // Menampilkan kurs populer
        renderPopularRates();

        // Informasi grafik
        updateChartInfo();

        // Menjadwalkan pembaruan berikutnya
        scheduleRefresh();

    } catch (error) {

        console.error("API Error:", error);

        updatedElement.textContent = "Gagal mengambil kurs";

        hasilElement.textContent = "Data tidak tersedia";

        detailElement.textContent = error.message;

        rateText.textContent = "Kurs tidak tersedia";

        errorElement.textContent = error.message;

    }

}


// ==========================================
// MENGHITUNG KONVERSI
// ==========================================

function calculateConversion() {

    const jumlah = Number(amountInput.value);

    const asal = asalSelect.value;
    const tujuan = tujuanSelect.value;

    if (!Number.isFinite(jumlah) || jumlah <= 0) {

        hasilElement.textContent = "Masukkan nominal valid";

        detailElement.textContent = "Nominal harus lebih besar dari nol.";

        return;

    }

    if (currentBase !== asal || !ratesData[tujuan]) {

        loadRates(asal);

        return;

    }

    const kurs = ratesData[tujuan];

    const hasil = jumlah * kurs;

    // Hasil konversi
    hasilElement.textContent = formatNumber(hasil, tujuan);

    // Detail kurs
    rateText.textContent = "Kurs tersedia";

    detailElement.textContent =
        `${jumlah.toLocaleString("id-ID")} ${asal} = ` +
        `${formatNumber(hasil, tujuan)}`;

    // Informasi grafik
    chartRate.textContent =
        `1 ${asal} = ${Number(kurs).toLocaleString("id-ID", {
            maximumFractionDigits: 6
        })} ${tujuan}`;

    chartPair.textContent = `${asal} ke ${tujuan}`;

}


// ==========================================
// TOMBOL JUMLAH CEPAT
// ==========================================

document.querySelectorAll(".quick-buttons button").forEach(button => {

    button.addEventListener("click", () => {

        amountInput.value = button.dataset.value;

        calculateConversion();

    });

});


// ==========================================
// PERUBAHAN NOMINAL
// ==========================================

amountInput.addEventListener("input", () => {

    calculateConversion();

});


// ==========================================
// PERUBAHAN MATA UANG ASAL
// ==========================================

asalSelect.addEventListener("change", () => {

    const asal = asalSelect.value;

    loadRates(asal, true);

});


// ==========================================
// PERUBAHAN MATA UANG TUJUAN
// ==========================================

tujuanSelect.addEventListener("change", () => {

    calculateConversion();

});


// ==========================================
// TUKAR MATA UANG
// ==========================================

document.getElementById("swap").addEventListener("click", () => {

    const asal = asalSelect.value;

    asalSelect.value = tujuanSelect.value;

    tujuanSelect.value = asal;

    loadRates(asalSelect.value, true);

});


// ==========================================
// MENAMPILKAN KURS POPULER
// ==========================================

function renderPopularRates() {

    const popularCurrencies = [
        { code: "IDR", name: "Indonesian Rupiah" },
        { code: "EUR", name: "Euro" },
        { code: "GBP", name: "British Pound" },
        { code: "JPY", name: "Japanese Yen" },
        { code: "SGD", name: "Singapore Dollar" },
        { code: "MYR", name: "Malaysian Ringgit" }
    ];

    popularList.innerHTML = "";

    popularCurrencies.forEach(currency => {

        const rate = ratesData[currency.code];

        if (rate === undefined) return;

        const item = document.createElement("div");

        item.className = "popular-item";

        const nameContainer = document.createElement("div");
        nameContainer.className = "popular-name";

        const icon = document.createElement("span");
        icon.className = "currency-icon";
        icon.textContent = currency.code;

        const nameInfo = document.createElement("div");

        const strong = document.createElement("strong");
        strong.textContent = currency.code;

        const small = document.createElement("small");
        small.textContent = currency.name;

        nameInfo.appendChild(strong);
        nameInfo.appendChild(small);

        nameContainer.appendChild(icon);
        nameContainer.appendChild(nameInfo);

        const rateContainer = document.createElement("div");
        rateContainer.className = "popular-rate";

        rateContainer.textContent =
            Number(rate).toLocaleString("id-ID", {
                maximumFractionDigits: 4
            });

        const rateSmall = document.createElement("small");
        rateSmall.textContent = `Per 1 ${currentBase}`;

        rateContainer.appendChild(rateSmall);

        item.appendChild(nameContainer);
        item.appendChild(rateContainer);

        popularList.appendChild(item);

    });

}


// ==========================================
// INFORMASI GRAFIK
// ==========================================

function updateChartInfo() {

    const asal = asalSelect.value;
    const tujuan = tujuanSelect.value;

    if (ratesData[tujuan]) {

        chartRate.textContent =
            `1 ${asal} = ${Number(ratesData[tujuan]).toLocaleString(
                "id-ID",
                { maximumFractionDigits: 6 }
            )} ${tujuan}`;

        chartPair.textContent = `${asal} ke ${tujuan}`;

    }

}


// ==========================================
// PEMBARUAN KURS OTOMATIS
// ==========================================

function scheduleRefresh() {

    if (refreshTimer) {
        clearTimeout(refreshTimer);
    }

    if (countdownTimer) {
        clearInterval(countdownTimer);
    }

    if (!nextUpdateTime) return;

    const remaining = nextUpdateTime - Date.now();

    if (remaining <= 0) {

        loadRates(asalSelect.value, true);

        return;

    }

    updatedElement.textContent =
        "Kurs diperbarui otomatis dalam " +
        formatCountdown(remaining);

    // Hitung mundur
    countdownTimer = setInterval(() => {

        const timeLeft = nextUpdateTime - Date.now();

        if (timeLeft <= 0) {

            clearInterval(countdownTimer);

            return;

        }

        updatedElement.textContent =
            "Pembaruan otomatis dalam " +
            formatCountdown(timeLeft);

    }, 1000);

    // Ambil data pada waktu update berikutnya
    refreshTimer = setTimeout(() => {

        loadRates(asalSelect.value, true);

    }, remaining + 1000);

}


// ==========================================
// FORMAT HITUNG MUNDUR
// ==========================================

function formatCountdown(milliseconds) {

    const seconds = Math.floor(milliseconds / 1000);

    const hours = Math.floor(seconds / 3600);

    const minutes = Math.floor((seconds % 3600) / 60);

    const remainingSeconds = seconds % 60;

    return `${hours} jam ${minutes} menit ${remainingSeconds} detik`;

}


// ==========================================
// CEK KURS KETIKA KEMBALI KE TAB
// ==========================================

document.addEventListener("visibilitychange", () => {

    if (!document.hidden && nextUpdateTime && Date.now() >= nextUpdateTime) {

        loadRates(asalSelect.value, true);

    }

});


// ==========================================
// JALANKAN APLIKASI
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    loadRates(asalSelect.value, true);

});
