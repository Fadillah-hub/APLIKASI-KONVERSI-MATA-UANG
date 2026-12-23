
from flask import Flask, render_template, request, redirect, url_for, flash, jsonify
import mysql.connector
import requests
from decimal import Decimal, InvalidOperation
from datetime import datetime

# ==========================================
# KONFIGURASI APLIKASI
# ==========================================

app = Flask(__name__)
app.secret_key = "uppa_fx_secret_key_2026"

# ==========================================
# KONFIGURASI DATABASE MYSQL
# ==========================================

DB_CONFIG = {
    "host": "localhost",
    "user": "root",
    "password": "",
    "database": "uppa_fx",
    "port": 3306
}

# ==========================================
# KONEKSI DATABASE
# ==========================================

def get_db():
    return mysql.connector.connect(**DB_CONFIG)


# ==========================================
# MEMBUAT TABEL RIWAYAT
# ==========================================

def init_db():

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS riwayat (
            id INT AUTO_INCREMENT PRIMARY KEY,
            jumlah DECIMAL(20,2) NOT NULL,
            mata_uang_asal VARCHAR(10) NOT NULL,
            mata_uang_tujuan VARCHAR(10) NOT NULL,
            kurs DECIMAL(20,8) NOT NULL,
            hasil DECIMAL(25,2) NOT NULL,
            catatan TEXT,
            tanggal DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)

    conn.commit()
    cursor.close()
    conn.close()


# ==========================================
# MENGAMBIL DATA KURS DARI API
# ==========================================

def get_exchange_data(base):

    base = base.upper()

    url = f"https://open.er-api.com/v6/latest/{base}"

    response = requests.get(url, timeout=15)
    response.raise_for_status()

    data = response.json()

    if data.get("result") != "success":
        raise ValueError("Data kurs tidak tersedia.")

    if "rates" not in data:
        raise ValueError("Data kurs tidak ditemukan.")

    return data


# ==========================================
# API KURS UNTUK JAVASCRIPT
# ==========================================

@app.route("/api/rates/<base>")

def api_rates(base):

    try:

        data = get_exchange_data(base)

        return jsonify({
            "success": True,
            "base_code": base.upper(),
            "rates": data["rates"],
            "last_update": data.get("time_last_update_utc"),
            "next_update": data.get("time_next_update_unix")
        })

    except Exception as e:

        return jsonify({
            "success": False,
            "error": str(e)
        }), 503


# ==========================================
# MENGAMBIL RIWAYAT
# ==========================================

def get_history():

    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    try:

        cursor.execute("""
            SELECT *
            FROM riwayat
            ORDER BY tanggal DESC, id DESC
        """)

        return cursor.fetchall()

    finally:

        cursor.close()
        conn.close()


# ==========================================
# HALAMAN UTAMA
# ==========================================

@app.route("/")

def index():

    currencies = [
        "USD", "IDR", "EUR", "GBP", "JPY",
        "SGD", "MYR", "AUD", "CAD", "CHF",
        "CNY", "HKD", "KRW", "THB", "PHP",
        "INR", "SAR", "AED", "NZD", "VND",
        "BND", "TWD", "SEK", "NOK", "DKK",
        "ZAR", "BRL", "MXN", "TRY", "RUB",
        "PKR", "BDT", "EGP", "KWD", "QAR",
        "OMR", "PLN", "CZK", "HUF", "ISK"
    ]

    try:

        riwayat = get_history()

    except mysql.connector.Error as e:

        riwayat = []
        flash(f"Gagal mengambil riwayat: {e}")

    return render_template(
        "index.html",
        currencies=currencies,
        riwayat=riwayat
    )


# ==========================================
# PROSES KONVERSI
# ==========================================

@app.route("/convert", methods=["POST"])

def convert():

    conn = None
    cursor = None

    try:

        jumlah = Decimal(request.form.get("jumlah", "0"))

        asal = request.form.get("asal", "").upper()
        tujuan = request.form.get("tujuan", "").upper()

        if not jumlah.is_finite() or jumlah <= 0:
            raise ValueError("Jumlah harus lebih besar dari nol.")

        if not asal or not tujuan:
            raise ValueError("Mata uang belum dipilih.")

        # Mengambil kurs terbaru
        data = get_exchange_data(asal)

        rates = data["rates"]

        if tujuan not in rates:
            raise ValueError("Mata uang tujuan tidak tersedia.")

        kurs = Decimal(str(rates[tujuan]))

        # Menghitung hasil
        hasil = jumlah * kurs

        # Menyimpan ke database
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO riwayat
            (
                jumlah,
                mata_uang_asal,
                mata_uang_tujuan,
                kurs,
                hasil,
                catatan
            )
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            str(jumlah),
            asal,
            tujuan,
            str(kurs),
            str(hasil),
            "Konversi berhasil"
        ))

        conn.commit()

        flash("Konversi berhasil dan riwayat tersimpan!")

    except (ValueError, InvalidOperation) as e:

        flash(f"Kesalahan: {e}")

    except requests.RequestException:

        flash("Gagal menghubungi API kurs. Periksa koneksi internet.")

    except Exception as e:

        flash(f"Terjadi kesalahan: {e}")

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

    return redirect(url_for("index") + "#history")


# ==========================================
# UPDATE CATATAN
# ==========================================

@app.route("/update/<int:id>", methods=["POST"])

def update(id):

    conn = None
    cursor = None

    try:

        catatan = request.form.get("catatan", "")

        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            UPDATE riwayat
            SET catatan = %s
            WHERE id = %s
        """, (catatan, id))

        conn.commit()

        if cursor.rowcount > 0:
            flash("Catatan berhasil diperbarui!")
        else:
            flash("Data tidak ditemukan.")

    except mysql.connector.Error as e:

        flash(f"Gagal memperbarui data: {e}")

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

    return redirect(url_for("index") + "#history")


# ==========================================
# DELETE RIWAYAT
# ==========================================

@app.route("/delete/<int:id>", methods=["POST"])

def delete(id):

    conn = None
    cursor = None

    try:

        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            DELETE FROM riwayat
            WHERE id = %s
        """, (id,))

        conn.commit()

        if cursor.rowcount > 0:
            flash("Riwayat berhasil dihapus!")
        else:
            flash("Data tidak ditemukan.")

    except mysql.connector.Error as e:

        flash(f"Gagal menghapus data: {e}")

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

    return redirect(url_for("index") + "#history")


# ==========================================
# HALAMAN ERROR
# ==========================================

@app.errorhandler(404)

def page_not_found(error):

    return "Halaman tidak ditemukan!", 404


# ==========================================
# MENJALANKAN APLIKASI
# ==========================================

if __name__ == "__main__":

    try:

        init_db()

        print("================================")
        print("       UPPA FX WEBSITE")
        print("================================")
        print("Database MySQL berhasil terhubung!")
        print("API kurs siap digunakan.")
        print("Server: http://127.0.0.1:5000")
        print("================================")

        app.run(
            host="127.0.0.1",
            port=5000,
            debug=True
        )

    except mysql.connector.Error as e:

        print("Gagal menghubungkan database MySQL!")
        print("Detail:", e)
