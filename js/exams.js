/**
 * PORTAL UJIAN MAN 3 HULU SUNGAI SELATAN
 * Exams Controller (v3.5 Update)
 * Class-First Student Selector, Auto-Loaded Participant Numbers, Token Verification
 */

const ExamsManager = {
  currentClassId: null,
  currentGrade: 'X',
  currentCategoryFilter: null,
  selectedExam: null,
  _examCache: [],

  /**
   * Load & Render Exams strictly for chosen class or special category
   */
  async loadClassExams(classId, grade, categoryFilter) {
    this.currentClassId = classId;
    this.currentGrade = grade;
    this.currentCategoryFilter = categoryFilter;
    await this.renderExamsList('examListContainer');
  },

  async renderExamsList(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 3rem 1rem;">
        <div style="margin: 0 auto 1rem; width: 36px; height: 36px; border: 3px solid var(--border-medium); border-top-color: var(--primary-600); border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
        <p style="color:var(--text-muted);">Memuat daftar mata pelajaran...</p>
      </div>
    `;

    let exams = [];
    try {
      exams = await window.DB.getExams(this.currentClassId, this.currentCategoryFilter, this.currentGrade);
    } catch(err) {
      console.warn('getExams error:', err);
    }

    if (exams && exams.length > 0) {
      exams.forEach(e => {
        const idx = this._examCache.findIndex(x => x.id === e.id);
        if (idx >= 0) this._examCache[idx] = e;
        else this._examCache.push(e);
      });
    }

    container.innerHTML = '';

    if (!exams || exams.length === 0) {
      container.innerHTML = `
        <div class="card" style="grid-column: 1/-1; text-align: center; padding: 3.5rem 1.5rem; background: var(--bg-surface-muted);">
          <svg style="width: 56px; height: 56px; color: var(--text-subtle); margin: 0 auto 1rem;" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 style="margin-bottom: 0.5rem; font-size: 1.25rem;">Tidak Ada Jadwal Ujian Aktif</h3>
          <p style="max-width: 440px; margin: 0 auto 1.5rem; font-size: 0.9rem; color: var(--text-muted);">
            Belum ada jadwal ujian aktif untuk rombel atau kategori yang dipilih saat ini.
          </p>
        </div>
      `;
      return;
    }

    const now = new Date();

    exams.forEach(exam => {
      const start = new Date(exam.start_at);
      const end = new Date(exam.end_at);
      
      let statusBadge = '';
      let isActionable = false;

      if (now < start) {
        statusBadge = `<span class="badge badge-warning">Akan Datang</span>`;
      } else if (now > end) {
        statusBadge = `<span class="badge badge-neutral">Selesai</span>`;
      } else {
        statusBadge = `<span class="badge badge-success"><span class="status-dot active"></span> Aktif</span>`;
        isActionable = true;
      }

      let typeBadgeClass = 'badge-primary';
      if (exam.type === 'Ujian Susulan') typeBadgeClass = 'badge-accent';
      else if (exam.type === 'Remedial') typeBadgeClass = 'badge-warning';
      else if (exam.type === 'Try Out') typeBadgeClass = 'badge-info';

      const card = document.createElement('div');
      card.className = 'exam-card animate-fade-in';
      card.innerHTML = `
        <div>
          <div class="exam-card-header">
            <span class="badge ${typeBadgeClass}">${Utils.escapeHtml(exam.type || 'Ujian Utama')}</span>
            ${statusBadge}
          </div>
          <div class="exam-card-subject">${Utils.escapeHtml(exam.subject || 'Mata Pelajaran')}</div>
          <h3 class="exam-card-title">${Utils.escapeHtml(exam.title)}</h3>
          <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.4; margin-bottom: 1rem;">
            ${exam.description || 'Silakan ikuti instruksi pengawas dan pastikan koneksi stabil.'}
          </p>

          <div class="exam-card-meta">
            <div class="meta-item">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>${exam.duration_minutes} Menit</span>
            </div>
            <div class="meta-item">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              <span>${Utils.formatTime(exam.start_at)} - ${Utils.formatTime(exam.end_at)}</span>
            </div>
          </div>
        </div>

        <div style="margin-top: 1.5rem;">
          <button class="btn btn-block ${isActionable ? 'btn-primary' : 'btn-secondary'}" 
                  ${!isActionable ? 'disabled' : ''} 
                  onclick="ExamsManager.openTokenModal('${exam.id}')">
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            ${isActionable ? 'MASUK UJIAN' : (now < start ? 'BELUM DIMULAI' : 'TELAH BERAKHIR')}
          </button>
        </div>
      `;

      container.appendChild(card);
    });
  },

  /**
   * Open Modal: 1. Select Class, 2. Select Registered Student & Number, 3. Entry Token
   */
  async openTokenModal(examId) {
    let exam = this._examCache.find(e => e.id === examId);
    if (!exam) {
      try {
        const exams = await window.DB.getAllExamsAdmin();
        exam = exams.find(e => e.id === examId);
      } catch(err) {
        console.warn('openTokenModal DB lookup failed:', err);
      }
    }
    if (!exam) {
      if (window.Utils) Utils.showToast('Gagal', 'Data ujian tidak ditemukan.', 'error');
      return;
    }

    this.selectedExam = exam;

    const modalBackdrop = document.getElementById('tokenModal');
    if (!modalBackdrop) return;

    const setSafe = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setSafe('modalExamTitle', exam.title);
    setSafe('modalExamSubject', exam.subject);
    setSafe('modalExamDuration', `${exam.duration_minutes} Menit`);

    const tokenInput = document.getElementById('tokenInput');
    if (tokenInput) {
      tokenInput.value = '';
      tokenInput.placeholder = 'MASUKKAN TOKEN';
    }

    const errEl = document.getElementById('tokenErrorMsg');
    if (errEl) errEl.style.display = 'none';

    // Alur 2 langkah: mulai dari langkah 1 (kelas + nomor peserta)
    this.verifiedStudent = null;
    const numberInput = document.getElementById('studentNumberInput');
    if (numberInput) numberInput.value = '';
    this._setTokenStep('identity');
    this._bindTokenModalKeys();

    // Populate Class Dropdown in Modal (Filtered by active grade only)
    const classSelect = document.getElementById('studentClassSelect');
    if (classSelect) {
      let classes = await window.DB.getClasses();
      
      // Strict separation: only show classes belonging to current grade
      if (this.currentGrade) {
        const gradeClasses = classes.filter(c => c.grade === this.currentGrade);
        if (gradeClasses.length > 0) classes = gradeClasses;
      }

      classSelect.innerHTML = `<option value="">-- Pilih Kelas Anda --</option>`;
      classes.forEach(c => {
        const isSelected = c.id === this.currentClassId;
        classSelect.innerHTML += `<option value="${c.id}" data-name="${c.name}" ${isSelected ? 'selected' : ''}>${c.name}</option>`;
      });

    }

    modalBackdrop.classList.add('active');
  },

  /* --------------------------------------------------------------------------
     MASUK UJIAN 2 LANGKAH
     Langkah 1: pilih kelas + ketik Nomor Peserta (No. Ujian) -> VERIFIKASI NOMOR
     Langkah 2: (hanya setelah nomor benar) masukkan Token Masuk -> lanjut
  -------------------------------------------------------------------------- */
  verifiedStudent: null,
  _tokenKeysBound: false,

  _normalizeNumber(value) {
    return String(value === null || value === undefined ? '' : value)
      .trim().toUpperCase().replace(/\s+/g, '');
  },

  _showTokenError(msg) {
    const el = document.getElementById('tokenErrorMsg');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.style.display = 'block';
    } else {
      el.style.display = 'none';
    }
  },

  _setTokenStep(step) {
    const isToken = step === 'token';
    const show = (id, on) => {
      const el = document.getElementById(id);
      if (el) el.style.display = on ? '' : 'none';
    };
    show('identityStepArea', !isToken);
    show('tokenStepArea', isToken);
    show('btnTokenCancel', !isToken);
    show('btnVerifyNumber', !isToken);
    show('btnBackToIdentity', isToken);
    show('btnVerifyToken', isToken);
    this._showTokenError('');
  },

  _bindTokenModalKeys() {
    if (this._tokenKeysBound) return;
    this._tokenKeysBound = true;
    const numberEl = document.getElementById('studentNumberInput');
    const tokenEl = document.getElementById('tokenInput');
    if (numberEl) {
      numberEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.verifyStudentNumber(); }
      });
    }
    if (tokenEl) {
      tokenEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.submitTokenVerification(); }
      });
    }
  },

  /**
   * Ganti kelas = verifikasi nomor harus diulang.
   */
  onModalClassChange() {
    this.verifiedStudent = null;
    this._setTokenStep('identity');
  },

  closeTokenModal() {
    const modalBackdrop = document.getElementById('tokenModal');
    if (modalBackdrop) modalBackdrop.classList.remove('active');
  },

  /**
   * Langkah 1: cocokkan Nomor Peserta yang diketik dengan data siswa di
   * kelas yang dipilih (data dari menu Admin > Data Siswa & No Peserta).
   */
  async verifyStudentNumber() {
    const classSelect = document.getElementById('studentClassSelect');
    const classId = classSelect ? classSelect.value : '';
    const className = classSelect && classSelect.selectedIndex > 0
      ? (classSelect.options[classSelect.selectedIndex].dataset.name || classSelect.options[classSelect.selectedIndex].text)
      : '';
    const numberEl = document.getElementById('studentNumberInput');
    const typed = this._normalizeNumber(numberEl ? numberEl.value : '');

    if (!classId) {
      this._showTokenError('Harap pilih Kelas Anda terlebih dahulu.');
      return;
    }
    if (!typed) {
      this._showTokenError('Harap masukkan Nomor Peserta Anda.');
      return;
    }
    this._showTokenError('');

    const btn = document.getElementById('btnVerifyNumber');
    if (btn) { btn.disabled = true; btn.textContent = 'Memeriksa...'; }

    try {
      const students = await window.DB.getStudents(classId);
      const found = (students || []).find(st => {
        const n = this._normalizeNumber(st.student_number);
        return n && n !== '-' && n === typed;
      });

      if (!found) {
        this._showTokenError('Nomor peserta tidak ditemukan di kelas ini. Periksa kembali kelas dan nomor Anda, atau hubungi proktor.');
        return;
      }

      this.verifiedStudent = {
        full_name: found.full_name,
        student_number: found.student_number,
        class_id: classId,
        class_name: className
      };

      const nameEl = document.getElementById('verifiedStudentName');
      const metaEl = document.getElementById('verifiedStudentMeta');
      if (nameEl) nameEl.textContent = found.full_name || '';
      if (metaEl) metaEl.textContent = `${className} • No. Peserta ${found.student_number}`;

      const tokenEl = document.getElementById('tokenInput');
      if (tokenEl) tokenEl.value = '';
      this._setTokenStep('token');
      if (tokenEl) tokenEl.focus();
    } catch (err) {
      console.error('verifyStudentNumber error:', err);
      this._showTokenError('Gagal memeriksa nomor peserta. Periksa koneksi internet lalu coba lagi.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'VERIFIKASI NOMOR'; }
    }
  },

  /**
   * Kembali ke langkah 1 (mis. salah ketik nomor / salah orang).
   */
  backToIdentityStep() {
    this.verifiedStudent = null;
    const tokenEl = document.getElementById('tokenInput');
    if (tokenEl) tokenEl.value = '';
    this._setTokenStep('identity');
  },

  /**
   * Langkah 2: verifikasi Token Masuk (hanya bisa setelah nomor terverifikasi).
   */
  async submitTokenVerification() {
    const v = this.verifiedStudent;
    if (!v) {
      this._setTokenStep('identity');
      this._showTokenError('Verifikasi Nomor Peserta Anda terlebih dahulu.');
      return;
    }

    const tokenEl = document.getElementById('tokenInput');
    const tokenInput = tokenEl ? tokenEl.value.trim() : '';
    if (!tokenInput) {
      this._showTokenError('Harap masukkan Token Masuk Ujian.');
      return;
    }
    this._showTokenError('');

    const verifyBtn = document.getElementById('btnVerifyToken');
    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = 'Memverifikasi...';
    }

    try {
      const result = await window.DB.verifyTokenAndStartSession(
        this.selectedExam.id,
        tokenInput,
        v.full_name,
        v.class_id,
        v.class_name,
        v.student_number
      );

      if (!result.success) {
        this._showTokenError(result.message || 'Token Masuk salah.');
        Utils.showToast('Verifikasi Gagal', result.message || 'Token tidak valid', 'error');
        return;
      }

      // Save active session in StorageManager
      StorageManager.saveActiveSession(result);

      // Close Token Modal
      this.closeTokenModal();

      // Open Device Diagnostic & Rules Modal
      this.openConfirmationModal(result);
    } catch (err) {
      console.error('Token verification error:', err);
      this._showTokenError(`Terjadi kesalahan: ${err.message || 'Gagal memverifikasi'}`);
    } finally {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'VERIFIKASI TOKEN & LANJUT';
      }
    }
  },

  /* --------------------------------------------------------------------------
     SCAN BARCODE / LINK UJIAN (Tanpa Token Masuk)
  -------------------------------------------------------------------------- */
  directLinkExam: null,
  _qrScanner: null,

  openDirectLinkModal(prefillExamId) {
    const modal = document.getElementById('directLinkModal');
    if (!modal) return;

    this.directLinkExam = null;
    document.getElementById('directLinkStepFind').style.display = 'block';
    document.getElementById('directLinkStepIdentity').style.display = 'none';
    document.getElementById('btnStartDirectSession').style.display = 'none';

    const urlInput = document.getElementById('directLinkUrlInput');
    if (urlInput) urlInput.value = prefillExamId || '';
    const errEl = document.getElementById('directLinkErrorMsg');
    if (errEl) errEl.style.display = 'none';
    const nameInput = document.getElementById('directNameInput');
    if (nameInput) nameInput.value = '';
    const classInput = document.getElementById('directClassInput');
    if (classInput) classInput.value = '';

    modal.classList.add('active');
    const container = modal.querySelector('.modal-container');
    if (container) container.scrollTop = 0;

    // Jika sudah datang lewat link (?ujian=ID), langsung cari ujiannya.
    if (prefillExamId) {
      this.resolveDirectLink();
    }
  },

  closeDirectLinkModal() {
    this.stopBarcodeScanner();
    const modal = document.getElementById('directLinkModal');
    if (modal) modal.classList.remove('active');
  },

  /**
   * Ambil kode/ID ujian dari teks yang di-scan atau ditempel. Menerima:
   * 1. Link buatan sistem kita sendiri (index.html?ujian=ID) — dari fitur Link/QR admin
   * 2. Link Google Form ASLI (yang sama dengan yang diisi admin di kolom Link Google Form saat bikin ujian)
   * 3. Kode/ID ujian polos
   */
  _extractGoogleFormId(text) {
    const match = (text || '').match(/forms\/d\/e\/([a-zA-Z0-9_-]+)/) || (text || '').match(/forms\/d\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  },

  async _findExamByLinkOrCode(text) {
    const raw = (text || '').trim();
    if (!raw) return null;

    // Jalur cepat (1 pembacaan): link ?ujian=ID atau kode ujian polos
    try {
      let quickId = null;
      try {
        const u = new URL(raw);
        quickId = (u.searchParams.get('ujian') || '').trim() || null;
      } catch (e) {
        if (/^[A-Za-z0-9_-]{6,}$/.test(raw)) quickId = raw;
      }
      if (quickId && window.DB && typeof window.DB._getExamById === 'function') {
        const quick = await window.DB._getExamById(quickId);
        if (quick) return quick;
      }
    } catch (err) {
      console.warn('Pencarian cepat ujian gagal, lanjut cara biasa:', err);
    }

    let exams = [];
    try {
      exams = await window.DB.getAllExamsAdmin();
    } catch (err) {
      console.warn('_findExamByLinkOrCode lookup failed:', err);
      return null;
    }

    // 1. Link buatan sistem sendiri: index.html?ujian=ID
    try {
      const url = new URL(raw);
      const fromQuery = url.searchParams.get('ujian');
      if (fromQuery) {
        const byId = exams.find(e => e.id === fromQuery.trim());
        if (byId) return byId;
      }
    } catch (e) { /* bukan URL absolut, lanjut cara lain */ }

    // 2. Link Google Form asli — cocokkan ID unik Google Form-nya
    const scannedFormId = this._extractGoogleFormId(raw);
    if (scannedFormId) {
      const byFormId = exams.find(e => this._extractGoogleFormId(e.form_url || '') === scannedFormId);
      if (byFormId) return byFormId;
    }

    // 3. Cocokkan persis dengan Link Google Form yang tersimpan di ujian (fallback)
    const byExactUrl = exams.find(e => (e.form_url || '').trim() === raw);
    if (byExactUrl) return byExactUrl;

    // 4. Kode/ID ujian polos
    const byId = exams.find(e => e.id === raw);
    if (byId) return byId;

    return null;
  },

  /* Format barcode yang dibaca: QR + barcode batang yang umum */
  _scannerFormats() {
    const F = window.Html5QrcodeSupportedFormats;
    if (!F) return undefined;
    return [F.QR_CODE, F.CODE_128, F.CODE_39, F.CODE_93, F.EAN_13, F.EAN_8,
            F.UPC_A, F.UPC_E, F.ITF, F.DATA_MATRIX, F.PDF_417, F.AZTEC];
  },

  /* Pesan yang jelas untuk masalah kamera */
  _cameraErrorMessage(err) {
    const blob = `${(err && err.name) || ''} ${(err && err.message) || ''} ${typeof err === 'string' ? err : ''}`;
    if (/NotAllowed|Permission|denied/i.test(blob)) {
      return 'Izin kamera ditolak. Buka Pengaturan HP > Aplikasi > Ujian MAN 3 HSS > Izin > Kamera > Izinkan, lalu coba lagi. Atau pakai "Pilih dari Foto".';
    }
    if (/NotFound|Requested device not found|no camera/i.test(blob)) {
      return 'Kamera tidak ditemukan di perangkat ini. Gunakan "Pilih dari Foto" atau tempel link ujian.';
    }
    if (/NotReadable|TrackStart|in use|Could not start/i.test(blob)) {
      return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.';
    }
    if (/secure|https|NotSupported/i.test(blob)) {
      return 'Kamera hanya bisa dipakai lewat koneksi aman (HTTPS).';
    }
    return 'Gagal membuka kamera. Coba lagi, atau gunakan "Pilih dari Foto".';
  },

  /* Hasil scan terbaca -> isi kolom link lalu cari ujiannya */
  _onScanSuccess(decodedText) {
    const urlInput = document.getElementById('directLinkUrlInput');
    if (urlInput) urlInput.value = decodedText;
    this.stopBarcodeScanner();
    this.resolveDirectLink();
  },

  async startBarcodeScanner() {
    const container = document.getElementById('directLinkScannerContainer');
    if (!container) return;

    if (!window.Html5Qrcode) {
      Utils.showToast('Gagal', 'Pustaka pemindai kamera gagal dimuat. Muat ulang halaman, atau gunakan "Pilih dari Foto".', 'error');
      return;
    }

    // Bersihkan pemindai sebelumnya (jika tombol ditekan lebih dari sekali)
    this.stopBarcodeScanner();
    await new Promise(r => setTimeout(r, 200));

    container.style.display = 'block';
    container.innerHTML =
      '<div id="directLinkQrWrap"><div id="directLinkQrReader"></div></div>' +
      '<div class="scan-hint">Arahkan kamera ke barcode/QR, jarak sekitar 15–25 cm, pastikan cukup terang dan tidak buram.</div>';

    // Render video lebih besar dari tampilan (lalu diperkecil lewat CSS transform),
    // karena pustaka membaca gambar sesuai ukuran video di layar.
    const visibleW = Math.max(200, container.clientWidth || 320);
    const factor = Math.max(1, Math.min(1.8, 1280 / visibleW));
    this._scanFactor = factor;
    const reader = document.getElementById('directLinkQrReader');
    const wrap = document.getElementById('directLinkQrWrap');
    reader.style.width = `${Math.round(visibleW * factor)}px`;
    reader.style.transform = `scale(${1 / factor})`;
    wrap.style.height = `${Math.round(visibleW * 0.75)}px`;

    const scanner = new Html5Qrcode('directLinkQrReader', { formatsToSupport: this._scannerFormats(), verbose: false });
    this._qrScanner = scanner;

    const onSuccess = (text) => this._onScanSuccess(text);
    const onFrameFail = () => { /* diabaikan: dipanggil tiap frame yang belum terbaca */ };

    // Seluruh bingkai kamera dibaca (tanpa kotak kecil) dengan resolusi cukup tinggi
    // supaya QR padat (mis. link Google Form panjang) tetap terbaca.
    const config = {
      fps: 12,
      videoConstraints: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
    };

    try {
      try {
        await scanner.start({ facingMode: 'environment' }, config, onSuccess, onFrameFail);
      } catch (firstErr) {
        if (this._qrScanner !== scanner) return;   // sudah dihentikan pengguna
        console.warn('Scanner facingMode gagal, coba pilih kamera manual:', firstErr);
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) throw firstErr;
        const cam = cameras.find(c => /back|belakang|rear|environment/i.test(c.label)) || cameras[cameras.length - 1];
        await scanner.start(cam.id, { fps: 12 }, onSuccess, onFrameFail);
      }
      this._fitScannerView();
    } catch (err) {
      console.warn('Camera scanner error:', err);
      if (this._qrScanner === scanner) {
        this.stopBarcodeScanner();
        Utils.showToast('Gagal Membuka Kamera', this._cameraErrorMessage(err), 'error');
      }
    }
  },

  /* Sesuaikan tinggi tampilan kamera (ukuran baca TIDAK diubah, hanya bingkai visual) */
  _fitScannerView() {
    const wrap = document.getElementById('directLinkQrWrap');
    const reader = document.getElementById('directLinkQrReader');
    if (!wrap || !reader) return;
    const F = this._scanFactor || 1;

    const fit = () => {
      const naturalH = reader.offsetHeight;
      if (!naturalH) return;
      const visibleH = naturalH / F;
      const maxH = Math.max(200, Math.min(window.innerHeight * 0.52, 460));
      const h = Math.min(visibleH, maxH);
      wrap.style.height = `${Math.round(h)}px`;
      const offset = (visibleH - h) / 2;   // potong atas/bawah secara visual jika bingkai terlalu tinggi
      reader.style.transform = `translateY(${-Math.round(offset)}px) scale(${1 / F})`;
    };

    fit();
    setTimeout(fit, 300);
    setTimeout(fit, 1000);

    if (this._scanResizeHandler) window.removeEventListener('resize', this._scanResizeHandler);
    this._scanResizeHandler = fit;
    window.addEventListener('resize', fit);
  },

  /* Scan dari foto / screenshot (cadangan kalau kamera sulit membaca) */
  async scanFromImage(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;

    if (!window.Html5Qrcode) {
      Utils.showToast('Gagal', 'Pustaka pemindai gagal dimuat. Muat ulang halaman.', 'error');
      input.value = '';
      return;
    }

    this.stopBarcodeScanner();

    let holder = document.getElementById('directLinkFileScanHolder');
    if (!holder) {
      holder = document.createElement('div');
      holder.id = 'directLinkFileScanHolder';
      holder.style.display = 'none';
      document.body.appendChild(holder);
    }

    const scanner = new Html5Qrcode('directLinkFileScanHolder', { formatsToSupport: this._scannerFormats(), verbose: false });
    try {
      const text = await scanner.scanFile(file, false);
      this._onScanSuccess(text);
    } catch (err) {
      console.warn('Scan dari foto gagal:', err);
      Utils.showToast('Tidak Terbaca', 'Barcode/QR pada foto tidak terbaca. Pastikan fotonya jelas, tidak buram, dan seluruh kodenya terlihat.', 'error');
    } finally {
      try { scanner.clear(); } catch (e) { /* abaikan */ }
      input.value = '';
    }
  },

  stopBarcodeScanner() {
    const container = document.getElementById('directLinkScannerContainer');

    // Reset tampilan SEKARANG JUGA (tidak menunggu promise library selesai),
    // supaya modal selalu bisa langsung tertutup meski proses stop kamera
    // di baliknya lambat/gagal.
    if (container) { container.style.display = 'none'; }

    if (this._scanResizeHandler) {
      window.removeEventListener('resize', this._scanResizeHandler);
      this._scanResizeHandler = null;
    }

    if (this._qrScanner) {
      const scannerToStop = this._qrScanner;
      this._qrScanner = null;
      try {
        scannerToStop.stop()
          .then(() => scannerToStop.clear())
          .catch(() => {})
          .finally(() => { if (container) container.innerHTML = ''; });
      } catch (e) {
        if (container) container.innerHTML = '';
      }
    }

    // Jaring pengaman tambahan: paksa hentikan SEMUA stream kamera aktif
    // di halaman ini, kalau-kalau library gagal melepaskannya sendiri.
    try {
      document.querySelectorAll('#directLinkScannerContainer video').forEach(video => {
        const stream = video.srcObject;
        if (stream && stream.getTracks) {
          stream.getTracks().forEach(track => track.stop());
        }
      });
    } catch (e) { /* abaikan */ }
  },

  async resolveDirectLink() {
    const urlInput = document.getElementById('directLinkUrlInput');
    const errEl = document.getElementById('directLinkErrorMsg');
    const inputText = urlInput ? urlInput.value.trim() : '';

    if (errEl) errEl.style.display = 'none';

    if (!inputText) {
      if (errEl) { errEl.textContent = 'Harap scan barcode atau tempel link ujian (Google Form) terlebih dahulu.'; errEl.style.display = 'block'; }
      return;
    }

    const findBtn = document.getElementById('btnFindDirectLink');
    if (findBtn) { findBtn.disabled = true; findBtn.textContent = 'Mencari...'; }

    let exam = await this._findExamByLinkOrCode(inputText);

    if (!exam) {
      // Link belum terdaftar sebagai ujian. Kalau memang terlihat seperti
      // link Google Form yang valid, langsung buat ujian baru otomatis
      // (tanpa perlu isi apapun) supaya bisa langsung dipakai.
      const looksLikeGoogleForm = this._extractGoogleFormId(inputText) || /^https?:\/\//i.test(inputText);
      if (!looksLikeGoogleForm) {
        if (findBtn) { findBtn.disabled = false; findBtn.textContent = 'Cari Ujian'; }
        if (errEl) {
          const shown = inputText.length > 80 ? inputText.slice(0, 77) + '...' : inputText;
          errEl.textContent = `Link/kode tidak dikenali. Pastikan itu link Google Form yang valid. (Terbaca: "${shown}")`;
          errEl.style.display = 'block';
        }
        return;
      }

      try {
        exam = await window.DB.createExamFromLink(inputText);
        Utils.showToast('Ujian Baru Dibuat', 'Link ini belum terdaftar, ujian baru otomatis dibuat & langsung aktif.', 'success');
      } catch (err) {
        console.error('Auto-create exam from link failed:', err);
        if (findBtn) { findBtn.disabled = false; findBtn.textContent = 'Cari Ujian'; }
        const denied = err && (err.code === 'permission-denied' || /permission/i.test(err.message || ''));
        const msg = denied
          ? 'Link ini tidak dikenali sebagai link Google Form (harus berawalan docs.google.com/forms atau forms.gle). Periksa kembali link-nya.'
          : `Gagal membuat ujian otomatis: ${err.message || 'Terjadi kesalahan'}`;
        if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; }
        return;
      }
    }

    if (findBtn) { findBtn.disabled = false; findBtn.textContent = 'Cari Ujian'; }

    if (exam.status !== 'active') {
      if (errEl) { errEl.textContent = 'Ujian ditemukan, tapi sedang DINONAKTIFKAN oleh proktor.'; errEl.style.display = 'block'; }
      return;
    }

    this.directLinkExam = exam;

    document.getElementById('directLinkExamSubject').textContent = exam.subject || '';
    document.getElementById('directLinkExamTitle').textContent = exam.title || '';
    document.getElementById('directLinkExamDuration').textContent = `${exam.duration_minutes} Menit`;

    document.getElementById('directLinkStepFind').style.display = 'none';
    document.getElementById('directLinkStepIdentity').style.display = 'block';
    document.getElementById('btnStartDirectSession').style.display = 'block';
  },

  async submitDirectEntry() {
    if (!this.directLinkExam) return;

    const nameInput = document.getElementById('directNameInput');
    const classInput = document.getElementById('directClassInput');
    const studentName = nameInput ? nameInput.value.trim() : '';
    const className = classInput ? classInput.value.trim() : '';

    const errorEl = document.getElementById('directLinkIdentityErrorMsg');
    if (errorEl) errorEl.style.display = 'none';

    if (!studentName) {
      if (errorEl) { errorEl.textContent = 'Harap tulis Nama Lengkap Anda.'; errorEl.style.display = 'block'; }
      return;
    }
    if (!className) {
      if (errorEl) { errorEl.textContent = 'Harap tulis Kelas Anda.'; errorEl.style.display = 'block'; }
      return;
    }

    const startBtn = document.getElementById('btnStartDirectSession');
    if (startBtn) { startBtn.disabled = true; startBtn.innerHTML = 'Memproses...'; }

    try {
      const result = await window.DB.startSessionByDirectLink(this.directLinkExam.id, studentName, className);

      if (!result.success) {
        if (errorEl) { errorEl.textContent = result.message || 'Gagal memulai sesi ujian.'; errorEl.style.display = 'block'; }
        Utils.showToast('Gagal', result.message || 'Gagal memulai sesi ujian.', 'error');
        return;
      }

      StorageManager.saveActiveSession(result);
      this.closeDirectLinkModal();
      this.openConfirmationModal(result);
    } catch (err) {
      console.error('submitDirectEntry error:', err);
      if (errorEl) { errorEl.textContent = `Terjadi kesalahan: ${err.message || 'Gagal memulai sesi'}`; errorEl.style.display = 'block'; }
    } finally {
      if (startBtn) { startBtn.disabled = false; startBtn.innerHTML = 'MULAI UJIAN'; }
    }
  },

  openConfirmationModal(sessionData) {
    const modal = document.getElementById('confirmModal');
    if (!modal) {
      window.location.href = 'exam.html';
      return;
    }

    const dev = Utils.getDeviceInfo();
    const setSafe = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setSafe('diagDevice', dev.deviceType);
    setSafe('diagBrowser', dev.browser);
    setSafe('diagNetwork', navigator.onLine ? 'Terhubung (Online)' : 'Terputus (Offline)');
    setSafe('diagFullscreen', dev.hasFullscreen ? 'Didukung' : 'Didukung Terbatas');

    const agreementCheckbox = document.getElementById('ruleAgreementCheckbox');
    if (agreementCheckbox) agreementCheckbox.checked = false;

    const btnStart = document.getElementById('btnStartExamGateway');
    if (btnStart) btnStart.disabled = true;

    modal.classList.add('active');
  },

  closeConfirmModal() {
    const modal = document.getElementById('confirmModal');
    if (modal) modal.classList.remove('active');
  },

  async launchExamGateway() {
    const agreementCheckbox = document.getElementById('ruleAgreementCheckbox');
    if (agreementCheckbox && !agreementCheckbox.checked) {
      Utils.showToast('Persetujuan Diperlukan', 'Harap centang persetujuan tata tertib ujian sebelum memulai.', 'warning');
      return;
    }

    try {
      const docEl = document.documentElement;
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen().catch(() => {});
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    } catch(err) {}

    this.closeConfirmModal();
    window.location.href = 'exam.html';
  }
};

window.ExamsManager = ExamsManager;
