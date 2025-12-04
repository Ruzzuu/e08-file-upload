# Laporan Tugas 8: e08-file-upload

Struktur projek dibagi menjadi empat aplikasi: dua backend dan dua frontend. Backend pertama berada di `backend/` dan melayani alur S3 Presigned URLs. Di dalamnya ada modul autentikasi JWT, modul posts, serta modul S3 yang menyediakan endpoint membuat URL unggah yang ditandatangani. Backend kedua, `backend-multer/`, fokus pada upload lokal menggunakan Multer. yang menyediakan endpoint `/upload` untuk menerima file multipart-form dan menyimpan ke folder `uploads/`, lalu terdapat file statis dari folder tersebut untuk dapat diakses oleh frontend. Dua frontend untuk backend tersebut adalah `frontend/` (untuk S3) dan `frontend-multer/` (untuk Multer). Keduanya memiliki halaman pembuatan post baru dan halaman mereply postingan, serta konteks autentikasi yang menyimpan token di localStorage. Pada kedua frontend, navigasi diperbaiki agar menggunakan `Link` dari Next.js sehingga perpindahan halaman tidak memicu reload penuh.

ada beberapa kebutuhan yang perlu dipenuhi. Pertama, instal Node.js (disarankan versi 18+) dan `pnpm` sebagai package manager. Kedua, siapkan MinIO untuk pendekatan S3: unduh `minio.exe` dan `mc.exe` dari situs resmi MinIO, jalankan server MinIO di direktori yang Anda inginkan, lalu buat bucket `uploads` dan atur agar kebijakan unduhan bersifat publik. Pengaturan env pada backend S3 memerlukan `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_BUCKET_NAME`, dan `S3_PUBLIC_URL`dll

Menjalankan projek saat pengembangan biasanya melibatkan beberapa proses secara paralel. Untuk pendekatan S3, jalankan MinIO terlebih dahulu dan biarkan prosesnya tetap hidup.

Kemudian jalankan backend S3 dengan `pnpm run start:dev` dari folder `backend/`

dan jalankan frontend S3 dengan `pnpm run dev` dari `frontend/`. Untuk pendekatan Multer, karena tidak memerlukan MinIO,

cukup jalankan backend-multer dan frontend-multer masing-masing dengan perintah yang sama dari folder mereka. Port bawaan yang digunakan adalah 3000 untuk backend dan 3001 untuk frontend.

Dari TODO yang diberikan, pekerjaan utama pada backend S3 adalah menulis `S3Service` yang melakukan validasi environment saat startup dan membuat presigned URL menggunakan AWS SDK v3 (`S3Client`, `PutObjectCommand`, dan `getSignedUrl`). Service ini menerima ekstensi file dan content-type dari frontend, menghasilkan nama file unik berbasis UUID, lalu mengembalikan `uploadUrl` (untuk di-`PUT` oleh frontend langsung ke MinIO/S3) dan `publicUrl` (untuk ditampilkan di UI). Controller `S3Controller` menyediakan endpoint POST `/s3/presigned-url` yang dilindungi JWT dan memanggil service tersebut.

Di frontend S3, alurnya adalah: pengguna memilih gambar, aplikasi meminta presigned URL ke backend, mengunggah binary file langsung ke `uploadUrl`, lalu mengirim request membuat post ke backend dengan `imagePath` yang mereferensikan nama file di bucket. Pekerjaan TODO pada Multer adalah menulis `UploadController` dengan interceptor Multer (validasi tipe file gambar, batas ukuran, penamaan file berbasis UUID), menyimpan file ke `backend-multer/uploads/`, dan mengembalikan `imagePath` kepada frontend. Frontend Multer mengunggah gambar dengan `FormData` ke `/upload`, lalu menyertakan `imagePath` saat membuat post.

Perbedaan mendasar antara pendekatan S3 Presigned URLs dan Multer. Dengan presigned URLs, file tidak melewati server aplikasi; frontend mengunggah langsung ke storage (MinIO atau AWS S3) menggunakan URL yang sementara dan aman. Ini mengurangi beban server aplikasi, meningkatkan skalabilitas, dan memudahkan integrasi dengan CDN atau kebijakan penyimpanan yang lebih kuat. Namun, pendekatan ini memerlukan komponen tambahan (MinIO/AWS S3), konfigurasi kredensial, dan penanganan CORS atau kebijakan akses. Di sisi lain, Multer jauh lebih sederhana: file dikirim ke server aplikasi, disimpan ke disk, dan disajikan kembali sebagai file statis. Pendekatan ini cocok untuk pengembangan lokal, prototyping, atau aplikasi kecil dengan beban rendah, tetapi beban jaringan dan IO ditanggung server aplikasi, storage lokal perlu dipelihara, dan skalabilitasnya terbatas tanpa arsitektur tambahan.

Karena alur presigned URL bergantung pada object storage, kita perlu menyalakan MinIO selama pengembangan. MinIO bertindak sebagai S3-kompatibel yang bisa berjalan secara lokal dan menyediakan endpoint API di port 9000 serta konsol admin di port 9001. Tanpa MinIO (atau layanan S3 lain), backend S3 tidak dapat menghasilkan presigned URL yang fungsional, dan frontend tidak memiliki tempat untuk menyimpan file.

Multer tidak memerlukan MinIO sebab file diunggah dan disimpan langsung di server aplikasi (folder `uploads/`). Dengan demikian, menjalankan MinIO hanya diwajibkan untuk pendekatan S3; pendekatan Multer tetap bekerja dengan dua proses saja (backend dan frontend).

Projek ini kini memiliki dua jalur upload yang berfungsi dan bisa dibandingkan langsung: S3 Presigned URLs untuk skala dan kinerja, serta Multer untuk kesederhanaan dan kecepatan memulai.


### Mengapa S3 Perlu MinIO dan Multer Tidak?

S3 Presigned URLs adalah fitur dari Amazon S3 merupa simple storage service yang:

1. Bukan file system biasa
2. Object Storage Service
3. Butuh S3-compatible endpoint untuk berkomunikasi

MinIO adalah S3-compatible object storage yang:
- Implementasi open-source dari S3 API
- Bisa jalan lokal untuk development
- Compatible dengan AWS SDK
- Menyediakan endpoint S3 di `http://localhost:9000`

Tanpa MinIO:
- Pakai AWS S3 asli (butuh AWS account, credit card)
- Bayar untuk setiap request dan storage
- Tidak bisa testing offline

Dengan MinIO:
- Testing lokal tanpa internet
- Gratis unlimited storage (di disk lokal)
- Sama persis seperti AWS S3 (API compatible)
- Development tanpa biaya

#### Multer Architecture

Multer adalah:
- Middleware Node.js untuk handle `multipart/form-data`
- Langsung save ke disk menggunakan `fs` (file system)
- Tidak butuh external service
- Built-in di aplikasi backend

Tidak Butuh MinIO karena:
```typescript
// Multer pakai file system langsung
storage: diskStorage({
  destination: './uploads', // Folder lokal
  filename: (req, file, cb) => {
    cb(null, `image-${uuidv4()}.jpg`); // Save langsung
  }
})
```

Perbandingan Dependency:
```
S3 Flow:
Browser → Backend → MinIO (S3) → Disk

Multer Flow:
Browser → Backend → Disk
```

### Kapan Pakai S3 vs Multer?

#### Gunakan S3 Presigned URLs jika:
 Aplikasi production dengan banyak user  
 Perlu scalability tinggi  
 Budget ada untuk S3 hosting  
 Perlu CDN untuk akses cepat global  
 Perlu availability tinggi (99.99%)  
 Team familiar dengan AWS/cloud  
 Perlu backup otomatis dan versioning  

#### Gunakan Multer jika:
 Proyek kecil/medium (<10k users)  
 Prototyping atau MVP  
 Budget terbatas  
 Control penuh atas files  
 Development lokal tanpa external service  
 Simple deployment (single server)  
 Tidak butuh CDN  

**Alasan S3 Lebih Baik untuk Production**:
1. Scalability: Unlimited storage, tidak terbatas disk server
2. Performance: Upload parallel langsung ke S3, tidak bottleneck di backend
3. CDN Integration: Easy integration dengan CloudFront/CDN
4. Security: Presigned URL temporary, auto-expire
5. Monitoring: Built-in metrics, logging, alerts
6. Backup: Otomatis versioning, cross-region replication

**Kapan Multer Tetap Lebih Baik**:
1. Budget: Tidak ada biaya tambahan
2. Simplicity: Tidak perlu setup external service
3. Control: Full control file management
4. Development: Cepat setup untuk prototyping

## Cara Menjalankan Aplikasi

### A. Menjalankan Versi S3 (3 Terminal/Windows)

#### Terminal 1: MinIO Server
```powershell
cd C:\Users\{username}\Downloads
.\minio.exe server minio-data --console-address ":9001"
```
**Output yang benar**:
```
MinIO Object Storage Server
API: http://127.0.0.1:9000
WebUI: http://127.0.0.1:9001
RootUser: minioadmin
RootPass: minioadmin
```
jangan tutup terminal ini! MinIO harus jalan terus.


#### Terminal 2: Backend S3
```powershell
cd c:\Users\fairu\campus\smt7\pbkk\e08-file-upload-Ruzzuu\backend
pnpm run start:dev
```
**Output yang benar**:
```
[Nest] Starting Nest application...
[Nest] S3Service initialized
[Nest] Bucket: uploads
[Nest] Nest application successfully started
```
**Tunggu** sampai muncul "successfully started".

#### Terminal 3: Frontend S3
```powershell
cd c:\Users\fairu\campus\smt7\pbkk\e08-file-upload-Ruzzuu\frontend
pnpm run dev
```
**Output yang benar**:
```
▲ Next.js 15.5.4 (Turbopack)
- Local:        http://localhost:3001
✓ Ready in 1900ms
```

Test: Buka http://localhost:3001  



### B. Menjalankan Versi Multer (2 Terminal/Windows)

#### Terminal 1: Backend Multer
```powershell
cd c:\Users\fairu\campus\smt7\pbkk\e08-file-upload-Ruzzuu\backend-multer
pnpm run start:dev
```
**Output yang benar**:
```
[Nest] Starting Nest application...
[Nest] Nest application successfully started
```

#### Terminal 2: Frontend Multer
```powershell
cd c:\Users\fairu\campus\smt7\pbkk\e08-file-upload-Ruzzuu\frontend-multer
pnpm run dev
```
**Output yang benar**:
```
▲ Next.js 15.5.4 (Turbopack)
- Local:        http://localhost:3001
✓ Ready in 1900ms
```

**Test**: Buka http://localhost:3001



### C. Penggunaan Aplikasi

#### 1. Register (First Time)
```
1. Buka http://localhost:3001/auth/register
2. Isi username: testuser
3. Isi password: password123
4. Klik Register
5. Otomatis login dan redirect ke homepage
```

#### 2. Login (Sudah Punya Akun)
```
1. Buka http://localhost:3001/auth/login
2. Isi username dan password
3. Klik Login
4. Redirect ke homepage
```
Harus login dulu sebelum bisa upload gambar!

#### 3. Create Post dengan Gambar
```
1. Pastikan sudah login (cek di kanan atas ada username)
2. Klik "Create New Post"
3. Isi content post
4. Klik "Choose File" dan pilih gambar
5. Preview gambar akan muncul
6. Klik "Create Post"
7. Wait... redirect ke homepage
8. Post dengan gambar muncul di list
```

#### 4. Reply dengan Gambar
```
1. Di homepage, klik "Reply" pada post manapun
2. Isi content reply
3. (Opsional) Upload gambar
4. Klik "Post Reply"
5. Redirect ke detail post
6. Reply muncul di bawah post
```

#### 5. View Gambar
**S3 Version**:
- Gambar diakses dari: `http://localhost:9000/uploads/{filename}`
- Direct link ke MinIO

**Multer Version**:
- Gambar diakses dari: `http://localhost:3000/uploads/{filename}`
- Static files served by NestJS

# Dokumentasi

s3
![alt text](image.png)

multer
![alt text](image-1.png)


