# iAssign — Reporting List Automation

Aplikasi web statis (100% client-side, tanpa backend) untuk otomasi pembagian jadwal reporting harian/malam, perhitungan Load Matrix berbasis History Log, dan ekspor file Excel (`.xlsx`).

File `index.html`, `404.html`, `.nojekyll`, dan folder `site-assets/` di root repository sudah berbentuk HTML statis siap pakai sehingga dapat langsung dipublikasikan dari branch `main` tanpa proses build di server atau GitHub Actions.

## Cara Publish Langsung dari Branch `main` (GitHub Pages)

1. Upload / push seluruh file repository ini ke branch `main` di GitHub (ubah nama repository menjadi `iAssign` di **Settings → General → Repository name** jika ingin link menjadi `/iAssign/`).
2. Buka **Settings → Pages** di repository GitHub Anda.
3. Pada **Build and deployment → Source**, pilih **Deploy from a branch**.
4. Pilih Branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
5. Website otomatis aktif di `https://<username>.github.io/iAssign/` (contoh: `https://harrasy4412.github.io/iAssign/`).

## Mengubah Kode & Regenerasi HTML Statis (Opsional)

Jika Anda mengedit kode sumber di `src/` atau `app.html`:

```bash
npm install
npm run dev    # Preview lokal di port 3000
npm run build  # Regenerasi index.html, 404.html, dan site-assets/ di root + dist/
```
