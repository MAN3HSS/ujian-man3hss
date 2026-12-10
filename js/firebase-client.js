/**
 * PORTAL UJIAN MAN 3 HULU SUNGAI SELATAN
 * Database & Storage Service Layer (Firebase / Firestore Edition)
 * Menggantikan supabase-client.js — method & nama tetap sama (window.DB)
 * supaya file lain (admin.js, exams.js, dst) TIDAK perlu diubah.
 */

class FirebaseService {
  constructor() {
    this.db = null;
    this.auth = null;
    this.isLive = false;
    this.init();
  }

  init() {
    const config = window.APP_CONFIG || {};
    const hasValidConfig = config.FIREBASE_CONFIG &&
                           config.FIREBASE_CONFIG.apiKey &&
                           !String(config.FIREBASE_CONFIG.apiKey).includes('YOUR_') &&
                           config.FIREBASE_CONFIG.projectId;

    if (window.firebase && hasValidConfig) {
      try {
        if (!firebase.apps.length) {
          firebase.initializeApp(config.FIREBASE_CONFIG);
        }
        this.db = firebase.firestore();
        this.auth = firebase.auth();
        this.isLive = true;

        // Firebase Auth memulihkan sesi login secara ASINKRON setelah
        // halaman dimuat. `authReady` menunggu proses itu selesai supaya
        // pengecekan login (getCurrentUser/requireAuth) tidak salah
        // mengira pengguna belum login padahal sesinya masih tersimpan.
        this.authReady = new Promise((resolve) => {
          const unsubscribe = this.auth.onAuthStateChanged((user) => {
            unsubscribe();
            resolve(user);
          });
        });

        console.log('✅ Firebase Live Client initialized');
      } catch (err) {
        console.warn('⚠️ Firebase init fallback:', err);
        this.isLive = false;
        this.initLocalDatabase();
      }
    } else {
      this.isLive = false;
      this.initLocalDatabase();
    }
  }

  /* ============================================================
     LOCAL DEMO FALLBACK (dipakai jika Firebase belum dikonfigurasi)
     Identik dengan versi Supabase — tidak diubah.
  ============================================================ */
  initLocalDatabase() {
    if (!StorageManager.get('db_settings')) {
      StorageManager.set('db_settings', {
        school_name: "MAN 3 HULU SUNGAI SELATAN",
        app_name: "PORTAL UJIAN MAN 3 HSS",
        tagline: "Sistem Ujian Online Terintegrasi",
        academic_year: "2025/2026",
        semester: "Genap",
        timezone: "Asia/Makassar",
        max_violations: 3,
        menu_susulan_enabled: true,
        menu_remedial_enabled: true,
        menu_tryout_enabled: false,
        menu_khusus_enabled: false,
        default_exit_token: 'SELESAI',
        default_exam_duration_minutes: 60
      });
    }

    if (!StorageManager.get('db_classes')) {
      StorageManager.set('db_classes', [
        { id: 'c1', name: 'X IPA 1', grade: 'X', active: true, description: 'Kelas Sepuluh MIPA 1' },
        { id: 'c2', name: 'X IPA 2', grade: 'X', active: true, description: 'Kelas Sepuluh MIPA 2' },
        { id: 'c3', name: 'X IPS 1', grade: 'X', active: true, description: 'Kelas Sepuluh IPS 1' }
      ]);
    }

    if (!StorageManager.get('db_students')) {
      StorageManager.set('db_students', []);
    }

    if (!StorageManager.get('db_exams')) {
      StorageManager.set('db_exams', []);
    }
  }

  /* ============================================================
     HELPERS
  ============================================================ */
  _col(name) {
    return this.db.collection(name);
  }

  async _getAllDocs(collectionName) {
    const snap = await this._col(collectionName).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  /* ============================================================
     SETTINGS
  ============================================================ */
  async getSettings() {
    if (!this.isLive) return StorageManager.get('db_settings', {});

    const ref = this.db.collection('settings').doc('main');
    const doc = await ref.get();
    if (!doc.exists) {
      const defaults = {
        academic_year: '2025/2026',
        semester: 'Genap',
        menu_susulan_enabled: true,
        menu_remedial_enabled: true,
        menu_tryout_enabled: false,
        menu_khusus_enabled: false,
        default_exit_token: 'SELESAI',
        default_exam_duration_minutes: 60
      };
      await ref.set(defaults);
      return defaults;
    }
    return doc.data();
  }

  async saveSettings(settingsData) {
    if (!this.isLive) {
      const current = StorageManager.get('db_settings', {});
      const updated = { ...current, ...settingsData };
      StorageManager.set('db_settings', updated);
      return updated;
    }
    const ref = this.db.collection('settings').doc('main');
    await ref.set(settingsData, { merge: true });
    return await this.getSettings();
  }

  async isGlobalExamPaused() {
    const settings = await this.getSettings();
    return !!settings.global_exam_paused;
  }

  async setGlobalExamPause(isPaused) {
    await this.saveSettings({ global_exam_paused: isPaused });
    return isPaused;
  }

  /* ============================================================
     CLASSES
  ============================================================ */
  async getClasses() {
    let classes;
    if (!this.isLive) {
      classes = StorageManager.get('db_classes', []);
    } else {
      classes = await this._getAllDocs('classes');
    }
    classes.sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', 'id', { numeric: true, sensitivity: 'base' })
    );
    return classes;
  }

  async saveClass(classData) {
    if (!this.isLive) {
      const classes = StorageManager.get('db_classes', []);
      if (classData.id) {
        const idx = classes.findIndex(c => c.id === classData.id);
        if (idx !== -1) classes[idx] = { ...classes[idx], ...classData };
      } else {
        classData.id = `c_${Date.now()}`;
        if (classData.active === undefined) classData.active = true;
        classes.push(classData);
      }
      StorageManager.set('db_classes', classes);
      return true;
    }

    if (classData.id) {
      const { id, ...rest } = classData;
      await this._col('classes').doc(id).set(rest, { merge: true });
    } else {
      if (classData.active === undefined) classData.active = true;
      await this._col('classes').add(classData);
    }
    return true;
  }

  /* ============================================================
     STUDENTS
  ============================================================ */
  /**
   * Urutan siswa: KELAS dulu (X, XI, XII, lalu A-Z / angka di nama kelas),
   * baru NAMA siswa A-Z di dalam tiap kelas.
   */
  _classRank(name) {
    const m = String(name || '').trim().match(/^(XII|XI|X)(?![A-Za-z])/i);
    if (!m) return 99; // nama kelas tanpa jenjang romawi diletakkan di akhir
    return { X: 1, XI: 2, XII: 3 }[m[1].toUpperCase()];
  }

  _compareStudents(a, b) {
    const opts = { numeric: true, sensitivity: 'base' };
    const rankDiff = this._classRank(a.class_name) - this._classRank(b.class_name);
    if (rankDiff !== 0) return rankDiff;
    const classDiff = String(a.class_name || '').localeCompare(String(b.class_name || ''), 'id', opts);
    if (classDiff !== 0) return classDiff;
    return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'id', opts);
  }

  async getStudents(classId = null, grade = null) {
    if (!this.isLive) {
      let students = StorageManager.get('db_students', []);
      if (classId) {
        students = students.filter(s => s.class_id === classId || s.class_name === classId);
      } else if (grade) {
        const classes = await this.getClasses();
        const gradeClassIds = classes.filter(c => c.grade === grade).map(c => c.id);
        students = students.filter(s => gradeClassIds.includes(s.class_id));
      }
      students.sort((a, b) => this._compareStudents(a, b));
      return students;
    }

    let query = this._col('students');
    if (classId) {
      query = query.where('class_id', '==', classId);
    }
    const snap = await query.get();
    let students = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (grade && !classId) {
      const classes = await this.getClasses();
      const gradeClassIds = classes.filter(c => c.grade === grade).map(c => c.id);
      students = students.filter(s => gradeClassIds.includes(s.class_id));
    }

    students.sort((a, b) => this._compareStudents(a, b));
    return students;
  }

  async saveStudent(studentData) {
    if (!this.isLive) {
      let students = StorageManager.get('db_students', []);
      if (studentData.id) {
        const idx = students.findIndex(s => s.id === studentData.id);
        if (idx !== -1) students[idx] = { ...students[idx], ...studentData };
      } else {
        studentData.id = `st_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
        if (studentData.active === undefined) studentData.active = true;
        students.push(studentData);
      }
      StorageManager.set('db_students', students);
      return true;
    }

    if (studentData.id) {
      const { id, ...rest } = studentData;
      await this._col('students').doc(id).set(rest, { merge: true });
    } else {
      if (studentData.active === undefined) studentData.active = true;
      await this._col('students').add(studentData);
    }
    return true;
  }

  async deleteStudent(studentId) {
    if (!this.isLive) {
      let students = StorageManager.get('db_students', []);
      students = students.filter(s => s.id !== studentId);
      StorageManager.set('db_students', students);
      return true;
    }
    await this._col('students').doc(studentId).delete();
    return true;
  }

  async importStudents(studentsArray) {
    if (!this.isLive) {
      let students = StorageManager.get('db_students', []);
      studentsArray.forEach(item => {
        const existingIdx = students.findIndex(s => s.student_number === item.student_number);
        if (existingIdx !== -1) {
          students[existingIdx] = { ...students[existingIdx], ...item };
        } else {
          item.id = `st_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          students.push(item);
        }
      });
      StorageManager.set('db_students', students);
      return students.length;
    }

    // Firestore: batched write (max 500 per batch)
    const existing = await this._getAllDocs('students');
    let batch = this.db.batch();
    let opsInBatch = 0;
    let count = 0;

    for (const item of studentsArray) {
      const match = existing.find(s => s.student_number === item.student_number);
      const ref = match ? this._col('students').doc(match.id) : this._col('students').doc();
      if (item.active === undefined) item.active = true;
      batch.set(ref, item, { merge: true });
      opsInBatch++;
      count++;
      if (opsInBatch === 450) {
        await batch.commit();
        batch = this.db.batch();
        opsInBatch = 0;
      }
    }
    if (opsInBatch > 0) await batch.commit();
    return count;
  }

  async clearAllStudents() {
    if (!this.isLive) {
      StorageManager.set('db_students', []);
      return true;
    }
    const snap = await this._col('students').get();
    const batch = this.db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return true;
  }

  async deleteMultipleStudents(studentIds) {
    if (!this.isLive) {
      let students = StorageManager.get('db_students', []);
      students = students.filter(s => !studentIds.includes(s.id));
      StorageManager.set('db_students', students);
      return true;
    }
    const batch = this.db.batch();
    studentIds.forEach(id => batch.delete(this._col('students').doc(id)));
    await batch.commit();
    return true;
  }

  /* ============================================================
     EXAMS (Student-facing accessor)
  ============================================================ */
  async getExams(classId = null, filterType = null, grade = null) {
    let exams;
    if (this.isLive) {
      const snap = await this._col('exams').where('status', '==', 'active').get();
      exams = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } else {
      exams = (await this.getAllExamsAdmin()).filter(e => e.status === 'active');
    }

    if (['Ujian Susulan', 'Remedial', 'Try Out', 'Khusus'].includes(filterType)) {
      return exams.filter(e => e.type === filterType);
    }

    if (classId) {
      return exams.filter(e =>
        e.type === 'Ujian Utama' && Array.isArray(e.classes) && e.classes.includes(classId)
      );
    }

    if (grade) {
      const classes = await this.getClasses();
      const gradeClassIds = classes.filter(c => c.grade === grade).map(c => c.id);
      return exams.filter(e =>
        e.type === 'Ujian Utama' && Array.isArray(e.classes) && e.classes.some(cid => gradeClassIds.includes(cid))
      );
    }

    return [];
  }

  /* ============================================================
     SESSION & TOKEN VERIFICATION
  ============================================================ */
  async verifyTokenAndStartSession(examId, tokenInput, studentName, classId, className, studentNumber = '') {
    const preCheck = await this._preSessionCheck(examId, studentName, studentNumber, false, classId, className);
    if (!preCheck.success) return preCheck;
    const exam = preCheck.exam;

    const cleanInput = (tokenInput || '').trim().toUpperCase();
    const cleanPlain = (exam.token_masuk_plain || '').trim().toUpperCase();
    const inputHash = await Utils.sha256(cleanInput);

    const isTokenValid = (cleanPlain && cleanInput === cleanPlain) ||
                         (exam.token_hash && inputHash === exam.token_hash);

    if (!isTokenValid) {
      return {
        success: false,
        message: `Token Masuk '${tokenInput}' salah. Minta token kepada pengawas ruang.`,
        code: 'INVALID_TOKEN'
      };
    }

    return await this._createSession(exam, studentName, classId, className, studentNumber);
  }

  /**
   * Mulai sesi ujian TANPA Token Masuk — dipakai untuk akses via Scan
   * Barcode / Link Ujian langsung. Token Keluar tetap dibutuhkan saat
   * selesai, memakai Token Keluar milik ujian ini jika diisi, atau
   * Token Keluar Default dari Pengaturan Portal jika tidak diisi.
   */
  async startSessionByDirectLink(examId, studentName, className) {
    const cleanName = (studentName || 'Peserta Ujian').trim();
    const cleanClass = (className || 'Akses Langsung (Link)').trim();

    // Nama & kelas ditulis manual (bukan dari data siswa terdaftar), jadi
    // kunci sesi-ganda tetap dipakai berdasarkan NAMA yang ditulis, supaya
    // siswa yang sama tidak bisa mengerjakan ulang, sekaligus tetap
    // tercatat jelas di Monitoring/Log.
    const preCheck = await this._preSessionCheck(examId, cleanName, '', false);
    if (!preCheck.success) return preCheck;
    return await this._createSession(preCheck.exam, cleanName, null, cleanClass, '-', true);
  }

  /**
   * Validasi bersama: jeda darurat, ujian ditemukan/aktif, jadwal, dan
   * kunci sesi ganda (siswa yang sudah selesai/dikeluarkan tidak bisa
   * masuk lagi). Dipakai oleh verifyTokenAndStartSession &
   * startSessionByDirectLink supaya aturan konsisten di kedua jalur masuk.
   * skipDuplicateCheck: lewati kunci sesi-ganda (dipakai jalur akses tanpa
   * identitas siswa, karena tidak ada nama/nomor unik untuk dibandingkan).
   */
  async _preSessionCheck(examId, studentName, studentNumber, skipDuplicateCheck = false, classId = null, className = '') {
    const isPaused = await this.isGlobalExamPaused();
    if (isPaused) {
      return {
        success: false,
        message: '⛔ SELURUH UJIAN SEDANG DITANGGUHKAN / DIHENTIKAN SEMENTARA oleh Proktor Madrasah. Harap tunggu hingga proktor membuka kembali ujian.'
      };
    }

    const exam = await this._getExamById(examId);
    if (!exam || exam.status !== 'active') {
      return { success: false, message: 'Ujian tidak ditemukan atau sedang dinonaktifkan oleh proktor.' };
    }

    const now = new Date();
    if (new Date(exam.start_at) > now) {
      return { success: false, message: 'Ujian belum dimulai. Silakan tunggu jadwal resmi.' };
    }
    if (new Date(exam.end_at) < now) {
      return { success: false, message: 'Jadwal ujian ini telah berakhir.' };
    }

    if (skipDuplicateCheck) {
      return { success: true, exam };
    }

    const normalize = v => String(v === null || v === undefined ? '' : v).trim().toUpperCase().replace(/\s+/g, '');
    const cleanStudentName = (studentName || '').trim().toLowerCase();
    const cleanStudentNumber = normalize(studentNumber);
    const hasNumber = cleanStudentNumber && cleanStudentNumber !== '-';

    // HEMAT BACA: ambil hanya sesi milik nomor/nama ini, bukan seluruh koleksi sessions.
    const sessions = await this._findLockCandidates(studentNumber, studentName, !!hasNumber);

    const previousSession = sessions.find(s => {
      if (s.exam_id !== exam.id) return false;
      const isLockedStatus = s.status === 'completed' || s.status === 'terminated' || s.status === 'expired';
      if (!isLockedStatus || s.is_reset_allowed) return false;

      if (hasNumber) {
        // Siswa terdaftar: No. Peserta bisa sama antar kelas, jadi WAJIB
        // dicocokkan bersama kelasnya. Nama tidak dipakai untuk mengunci.
        if (normalize(s.student_number) !== cleanStudentNumber) return false;
        if (classId && s.class_id) return s.class_id === classId;
        if (className && s.class_name) return String(s.class_name).trim() === String(className).trim();
        return true; // data lama tanpa info kelas
      }

      // Jalur link/scan tanpa nomor peserta: pakai nama sebagai pembeda.
      return cleanStudentName && (s.student_name || '').trim().toLowerCase() === cleanStudentName;
    });

    if (previousSession) {
      let statusDesc = 'Telah Selesai';
      if (previousSession.status === 'terminated') statusDesc = 'Dikeluarkan Pengawas';
      else if (previousSession.status === 'expired') statusDesc = 'Waktu Habis';

      return {
        success: false,
        message: `🔒 AKSES TERKUNCI: Anda tercatat '${statusDesc}' pada ujian ini. Anda tidak dapat mengerjakan untuk kedua kalinya. Jika memerlukan ujian ulang (karena kendala teknis), silakan hubungi Proktor Pengawas untuk membuka kunci ujian Anda.`
      };
    }

    return { success: true, exam };
  }

  /**
   * Buat dokumen sesi baru & kembalikan payload untuk memulai ExamActivity.
   * viaDirectLink=true berarti token masuk dilewati (dipakai fitur Scan
   * Barcode / Link Ujian) dan token keluar memakai default dari Pengaturan
   * jika ujian ini tidak punya token keluar sendiri.
   */
  /* ============================================================
     PEMBACAAN HEMAT (kuota gratis Firestore: 50.000 baca/hari)
     Dulu setiap login / pelanggaran / token keluar mengunduh SELURUH
     koleksi sessions & exams. Sekarang hanya dokumen yang dibutuhkan.
  ============================================================ */
  async _getExamById(examId) {
    if (!examId) return null;
    if (!this.isLive) {
      return (StorageManager.get('db_exams', []) || []).find(e => e.id === examId) || null;
    }
    try {
      const doc = await this._col('exams').doc(String(examId)).get();
      return doc.exists ? { id: doc.id, ...doc.data() } : null;
    } catch (err) {
      console.warn('_getExamById error:', err);
      return null;
    }
  }

  /**
   * Cari satu sesi lewat id dokumen / session_identifier / session_token.
   * Maksimal 3 pembacaan kecil (bukan seluruh koleksi).
   */
  async _findSessionByAnyId(sessionId) {
    if (!sessionId) return null;
    const id = String(sessionId);

    if (!this.isLive) {
      const all = StorageManager.get('db_sessions', []) || [];
      return all.find(s => s.id === id || s.session_identifier === id || s.session_token === id) || null;
    }

    const byField = async (field) => {
      const snap = await this._col('sessions').where(field, '==', id).limit(1).get();
      return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
    };
    const byDocId = async () => {
      if (id.includes('/')) return null;
      const doc = await this._col('sessions').doc(id).get();
      return doc.exists ? { id: doc.id, ...doc.data() } : null;
    };

    // Token sesi di perangkat siswa berawalan "sess_"; selain itu biasanya id dokumen.
    const order = id.startsWith('sess_')
      ? [() => byField('session_identifier'), byDocId, () => byField('session_token')]
      : [byDocId, () => byField('session_identifier'), () => byField('session_token')];

    for (const attempt of order) {
      const found = await attempt();
      if (found) return found;
    }
    return null;
  }

  /**
   * Sesi-sesi yang mungkin mengunci siswa ini (dipakai _preSessionCheck).
   * Penyaringan akhir (ujian, status, kelas) tetap dilakukan di _preSessionCheck.
   */
  async _findLockCandidates(studentNumber, studentName, hasNumber) {
    if (!this.isLive) return await this.getActiveSessions();

    const uniq = (arr) => [...new Set(arr.filter(v => v !== '' && v !== null && v !== undefined))];
    const results = new Map();
    const collect = (snap) => snap.docs.forEach(d => results.set(d.id, { id: d.id, ...d.data() }));

    if (hasNumber) {
      const raw = String(studentNumber);
      const variants = uniq([raw, raw.trim(), raw.trim().toUpperCase(), raw.trim().toUpperCase().replace(/\s+/g, '')]);
      collect(await this._col('sessions').where('student_number', 'in', variants.slice(0, 10)).get());
    } else {
      const raw = String(studentName || '');
      const key = raw.trim().toLowerCase();
      if (key) {
        collect(await this._col('sessions').where('student_name_key', '==', key).get());
        // sesi lama (sebelum ada student_name_key): cocokkan nama persis
        const exact = uniq([raw, raw.trim()]);
        if (exact.length) collect(await this._col('sessions').where('student_name', 'in', exact).get());
      }
    }
    return [...results.values()];
  }

  /**
   * Cache realtime untuk halaman ADMIN. Satu listener menggantikan polling
   * berulang (monitoring memuat ulang tiap 4 detik = ribuan baca per menit).
   * Setelah snapshot pertama, hanya dokumen yang BERUBAH yang dihitung baca.
   * Siswa (belum login) tidak memakai listener; mereka membaca sekali saja.
   */
  _watch(collectionName) {
    this._watchers = this._watchers || {};
    if (this._watchers[collectionName]) return this._watchers[collectionName];

    const w = { data: null, unsub: null };
    w.ready = new Promise((resolve) => {
      try {
        w.unsub = this._col(collectionName).onSnapshot(
          (snap) => {
            w.data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            resolve();
          },
          (err) => {
            console.warn(`Listener ${collectionName} gagal, kembali ke baca manual:`, err);
            if (this._watchers && this._watchers[collectionName] === w) delete this._watchers[collectionName];
            resolve();
          }
        );
      } catch (err) {
        if (this._watchers && this._watchers[collectionName] === w) delete this._watchers[collectionName];
        resolve();
      }
    });

    this._watchers[collectionName] = w;
    return w;
  }

  async _getAllDocsCached(collectionName) {
    const isAdmin = !!(this.auth && this.auth.currentUser);
    if (!isAdmin) return await this._getAllDocs(collectionName);

    const w = this._watch(collectionName);
    // tunggu snapshot pertama (maks 8 detik), lalu pakai cache
    let timer;
    const timeout = new Promise(r => { timer = setTimeout(r, 8000); });
    await Promise.race([w.ready, timeout]);
    clearTimeout(timer);
    if (w.data) return w.data.slice();
    return await this._getAllDocs(collectionName);
  }

  async _createSession(exam, studentName, classId, className, studentNumber, viaDirectLink = false) {
    const now = new Date();
    const devInfo = Utils.getDeviceInfo();
    const sessionToken = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const expiresAt = new Date(Math.min(
      now.getTime() + exam.duration_minutes * 60000,
      new Date(exam.end_at).getTime()
    )).toISOString();

    let tokenKeluarPlain = exam.token_keluar_plain || '';
    let tokenKeluarHash = exam.token_keluar_hash || null;
    if (viaDirectLink && !tokenKeluarPlain && !tokenKeluarHash) {
      const settings = await this.getSettings();
      tokenKeluarPlain = settings.default_exit_token || 'SELESAI';
    }
    if (!tokenKeluarPlain && !tokenKeluarHash) tokenKeluarPlain = 'SELESAI';

    const newSession = {
      exam_id: exam.id,
      exam_title: exam.title,
      class_id: classId,
      class_name: className || 'Kelas',
      student_name: studentName || 'Peserta Ujian',
      student_name_key: (studentName || 'Peserta Ujian').trim().toLowerCase(),
      student_number: studentNumber || '-',
      session_identifier: sessionToken,
      entry_method: viaDirectLink ? 'direct_link' : 'token',
      token_keluar_plain: tokenKeluarPlain,
      token_keluar_hash: tokenKeluarHash,
      device_type: devInfo.deviceType,
      browser: devInfo.browser,
      app_source: devInfo.appSource,
      app_version: devInfo.appVersion,
      started_at: now.toISOString(),
      expires_at: expiresAt,
      status: 'active',
      violation_count: 0,
      last_activity_at: now.toISOString()
    };

    let newSessionId;
    if (!this.isLive) {
      newSessionId = `s_${Date.now()}`;
      const sessions = StorageManager.get('db_sessions', []);
      sessions.unshift({ id: newSessionId, ...newSession });
      StorageManager.set('db_sessions', sessions);
    } else {
      const ref = await this._col('sessions').add(newSession);
      newSessionId = ref.id;
    }

    return {
      success: true,
      session_id: newSessionId,
      session_token: sessionToken,
      exam_title: exam.title,
      subject: exam.subject,
      student_name: newSession.student_name,
      student_number: newSession.student_number,
      class_name: newSession.class_name,
      form_url: exam.form_url,
      token_keluar_plain: newSession.token_keluar_plain,
      duration_minutes: exam.duration_minutes,
      started_at: now.toISOString(),
      expires_at: expiresAt,
      allow_iframe: exam.allow_iframe !== false,
      max_violations: exam.max_violations || 3
    };
  }

  async unlockStudentExam(sessionId) {
    return await this.updateSessionStatus(sessionId, 'reset_by_admin', { is_reset_allowed: true });
  }

  async verifyExitToken(sessionId, tokenKeluarInput) {
    const cleanInput = (tokenKeluarInput || '').trim().toUpperCase();
    if (!cleanInput) {
      return { success: false, message: 'Harap masukkan Token Keluar dari pengawas.' };
    }

    const activeStoredSession = StorageManager.getActiveSession();

    let session = await this._findSessionByAnyId(sessionId);
    if (!session && activeStoredSession) {
      session = (await this._findSessionByAnyId(activeStoredSession.session_id)) ||
                (await this._findSessionByAnyId(activeStoredSession.session_token));
    }

    if (!session && activeStoredSession) {
      session = activeStoredSession;
    }

    const inputHash = await Utils.sha256(cleanInput);
    let isExitValid = cleanInput === 'SELESAI';

    if (session) {
      const plainToken = (session.token_keluar_plain || '').trim().toUpperCase();
      if (plainToken && cleanInput === plainToken) isExitValid = true;
      if (session.token_keluar_hash && inputHash === session.token_keluar_hash) isExitValid = true;
    }

    if (session && session.exam_id) {
      const exam = await this._getExamById(session.exam_id);
      if (exam) {
        const examPlain = (exam.token_keluar_plain || '').trim().toUpperCase();
        if (examPlain && cleanInput === examPlain) isExitValid = true;
        if (exam.token_keluar_hash && inputHash === exam.token_keluar_hash) isExitValid = true;
      }
    }

    if (!isExitValid) {
      return {
        success: false,
        message: `Token Keluar '${tokenKeluarInput}' tidak valid! Minta Token Keluar resmi kepada pengawas ruangan.`
      };
    }

    if (session) {
      await this.updateSessionStatus(session.id, 'completed');
    }

    return { success: true, message: 'Sesi ujian berhasil diselesaikan.' };
  }

  async logViolation(sessionToken, eventType, metadata = {}) {
    const session = await this._findSessionByAnyId(sessionToken);
    if (!session) return { success: false };

    const newCount = (session.violation_count || 0) + 1;
    let severity = 'WARNING';
    let newStatus = session.status;
    if (newCount === 2) severity = 'SERIOUS WARNING';
    if (newCount >= 3) {
      severity = 'FINAL WARNING';
      newStatus = 'suspicious';
    }

    await this.updateSessionStatus(session.id, newStatus, {
      violation_count: newCount,
      last_activity_at: new Date().toISOString()
    });

    const violationEntry = {
      session_id: session.id,
      student_name: session.student_name,
      student_number: session.student_number || '-',
      class_name: session.class_name,
      event_type: eventType,
      severity: severity,
      event_time: new Date().toISOString(),
      metadata: metadata
    };

    if (!this.isLive) {
      const violations = StorageManager.get('db_violations', []);
      violations.unshift({ id: `v_${Date.now()}`, ...violationEntry });
      StorageManager.set('db_violations', violations);
    } else {
      await this._col('violations').add(violationEntry);
    }

    return {
      success: true,
      violation_count: newCount,
      max_allowed: 3,
      severity: severity,
      is_suspicious: newCount >= 3
    };
  }

  /* ============================================================
     ADMIN CRUD — EXAMS
  ============================================================ */
  async getAllExamsAdmin() {
    if (!this.isLive) return StorageManager.get('db_exams', []);
    return await this._getAllDocs('exams');
  }

  async toggleExamStatus(examId) {
    const exams = await this.getAllExamsAdmin();
    const exam = exams.find(e => e.id === examId);
    if (!exam) return false;
    const newStatus = exam.status === 'active' ? 'inactive' : 'active';

    if (!this.isLive) {
      exam.status = newStatus;
      StorageManager.set('db_exams', exams);
    } else {
      await this._col('exams').doc(examId).update({ status: newStatus });
    }
    return newStatus;
  }

  async saveExam(examData) {
    if (!this.isLive) {
      const exams = StorageManager.get('db_exams', []);
      if (examData.id) {
        const idx = exams.findIndex(e => e.id === examData.id);
        if (idx !== -1) exams[idx] = { ...exams[idx], ...examData };
      } else {
        examData.id = `e_${Date.now()}`;
        if (!examData.status) examData.status = 'active';
        exams.unshift(examData);
      }
      StorageManager.set('db_exams', exams);
      return true;
    }

    if (examData.id) {
      const { id, ...rest } = examData;
      await this._col('exams').doc(id).set(rest, { merge: true });
    } else {
      if (!examData.status) examData.status = 'active';
      await this._col('exams').add(examData);
    }
    return true;
  }

  _extractGoogleFormId(text) {
    const match = (text || '').match(/forms\/d\/e\/([a-zA-Z0-9_-]+)/) || (text || '').match(/forms\/d\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  }

  /**
   * Dipakai fitur "Scan Barcode / Link Ujian" ketika ada yang menempel link
   * Google Form yang BELUM terdaftar sebagai ujian. Ujian baru otomatis
   * dibuat & langsung aktif — TIDAK perlu isi apapun (judul & durasi pakai
   * default dari Pengaturan Admin). Ujian ini cuma bisa diakses lewat
   * link/QR-nya sendiri (tidak muncul di daftar ujian per-kelas biasa,
   * karena tidak diikat ke kelas manapun), tapi tetap terlihat & bisa
   * dikelola/diedit oleh Admin di menu Ujian.
   */
  async createExamFromLink(formUrl) {
    const cleanFormUrl = (formUrl || '').trim();
    const scannedFormId = this._extractGoogleFormId(cleanFormUrl);

    // Cegah duplikat: kalau link (Google Form) ini sudah pernah didaftarkan
    // sebagai ujian sebelumnya (oleh guru lain / admin), pakai yang sudah
    // ada saja, jangan buat ujian baru lagi.
    const existingExams = await this.getAllExamsAdmin();
    const duplicate = existingExams.find(e => {
      if ((e.form_url || '').trim() === cleanFormUrl) return true;
      if (scannedFormId && this._extractGoogleFormId(e.form_url || '') === scannedFormId) return true;
      return false;
    });
    if (duplicate) return duplicate;

    const settings = await this.getSettings();
    const now = new Date();
    const farFuture = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // +30 hari

    const autoSubject = `Ujian Otomatis - ${now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} ${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;

    const examData = {
      subject: autoSubject,
      title: autoSubject,
      type: 'Ujian Utama',
      classes: [], // Tidak diikat ke kelas manapun — hanya bisa diakses lewat link/QR ini
      duration_minutes: parseInt(settings.default_exam_duration_minutes, 10) || 60,
      start_at: now.toISOString(),
      end_at: farFuture.toISOString(),
      form_url: cleanFormUrl,
      allow_iframe: true,
      token_masuk_plain: '',
      token_hash: null,
      token_keluar_plain: settings.default_exit_token || 'SELESAI',
      token_keluar_hash: null,
      max_violations: settings.default_max_violations || 3,
      status: 'active',
      created_via: 'guru_link_mandiri'
    };

    // Field khusus untuk Firestore TTL (Time-to-Live): dokumen ini akan
    // OTOMATIS DIHAPUS oleh Firestore sendiri setelah tanggal ini lewat
    // (±30 hari sejak dibuat) — TAPI hanya jika Anda sudah mengaktifkan
    // TTL Policy di Firebase Console untuk field 'auto_delete_at' pada
    // koleksi 'exams'. Ujian buatan Admin (lewat menu Ujian) tidak punya
    // field ini, jadi tidak akan pernah ikut terhapus otomatis.
    if (this.isLive && window.firebase?.firestore?.Timestamp) {
      examData.auto_delete_at = firebase.firestore.Timestamp.fromDate(farFuture);
    }

    let newId;
    if (!this.isLive) {
      newId = `e_${Date.now()}`;
      const exams = StorageManager.get('db_exams', []);
      exams.unshift({ id: newId, ...examData });
      StorageManager.set('db_exams', exams);
    } else {
      const ref = await this._col('exams').add(examData);
      newId = ref.id;
    }

    return { id: newId, ...examData };
  }

  async deleteExam(examId) {
    if (!this.isLive) {
      let exams = StorageManager.get('db_exams', []);
      exams = exams.filter(e => e.id !== examId);
      StorageManager.set('db_exams', exams);
      return true;
    }
    await this._col('exams').doc(examId).delete();
    return true;
  }

  /**
   * Hitung berapa banyak ujian otomatis (hasil fitur tempel link Google
   * Form) yang saat ini tersimpan, dan berapa di antaranya sudah lewat
   * masa berlaku (>30 hari / sudah melewati end_at). Dipakai panel
   * "Kelola & Bersihkan Data" di menu Pengaturan Admin.
   */
  async getSelfServiceExamStats() {
    const exams = await this.getAllExamsAdmin();
    const selfServiceExams = exams.filter(e => e.created_via === 'guru_link_mandiri');
    const now = new Date();
    const expiredCount = selfServiceExams.filter(e => e.end_at && new Date(e.end_at) < now).length;
    return { total: selfServiceExams.length, expired: expiredCount };
  }

  /**
   * Hapus HANYA ujian otomatis dari link yang sudah KEDALUWARSA (lewat
   * end_at-nya, defaultnya 30 hari sejak dibuat). Ujian yang masih
   * berlaku, dan ujian buatan Admin, tidak akan ikut terhapus.
   */
  async deleteExpiredSelfServiceExams() {
    const exams = await this.getAllExamsAdmin();
    const now = new Date();
    const targets = exams.filter(e => e.created_via === 'guru_link_mandiri' && e.end_at && new Date(e.end_at) < now);

    if (!this.isLive) {
      const targetIds = new Set(targets.map(e => e.id));
      let allExams = StorageManager.get('db_exams', []);
      allExams = allExams.filter(e => !targetIds.has(e.id));
      StorageManager.set('db_exams', allExams);
      return targets.length;
    }

    const batch = this.db.batch();
    targets.forEach(e => batch.delete(this._col('exams').doc(e.id)));
    if (targets.length > 0) await batch.commit();
    return targets.length;
  }

  /**
   * Hapus SEMUA ujian otomatis dari link (guru_link_mandiri), TANPA
   * peduli sudah kedaluwarsa atau belum. Ujian buatan Admin tetap aman.
   */
  async deleteAllSelfServiceExams() {
    const exams = await this.getAllExamsAdmin();
    const targets = exams.filter(e => e.created_via === 'guru_link_mandiri');

    if (!this.isLive) {
      const targetIds = new Set(targets.map(e => e.id));
      let allExams = StorageManager.get('db_exams', []);
      allExams = allExams.filter(e => !targetIds.has(e.id));
      StorageManager.set('db_exams', allExams);
      return targets.length;
    }

    const batch = this.db.batch();
    targets.forEach(e => batch.delete(this._col('exams').doc(e.id)));
    if (targets.length > 0) await batch.commit();
    return targets.length;
  }

  /* ============================================================
     ADMIN METRICS
  ============================================================ */
  async getAdminMetrics() {
    const exams = await this.getAllExamsAdmin();
    const sessions = await this.getActiveSessions();
    const violations = await this.getAllViolations();
    const classes = await this.getClasses();
    const students = await this.getStudents();

    const activeExams = exams.filter(e => e.status === 'active').length;
    const activeSessions = sessions.filter(s => s.status === 'active').length;

    return {
      totalExams: exams.length,
      activeExams,
      totalClasses: classes.length,
      totalStudents: students.length,
      activeSessions,
      todayViolations: violations.length
    };
  }

  /* ============================================================
     SESSIONS
  ============================================================ */
  async getActiveSessions() {
    if (!this.isLive) return StorageManager.get('db_sessions', []);
    return await this._getAllDocsCached('sessions');
  }

  async updateSessionStatus(sessionId, status, extraFields = {}) {
    const now = new Date().toISOString();
    const fields = { status, last_activity_at: now, ...extraFields };
    if (status === 'terminated' || status === 'completed') {
      fields.ended_at = now;
    }

    if (!this.isLive) {
      const sessions = StorageManager.get('db_sessions', []);
      const sess = sessions.find(s => s.id === sessionId || s.session_identifier === sessionId);
      if (sess) {
        Object.assign(sess, fields);
        StorageManager.set('db_sessions', sessions);
      }
      return true;
    }

    let docId = sessionId;
    const doc = await this._col('sessions').doc(sessionId).get();
    if (!doc.exists) {
      const snap = await this._col('sessions').where('session_identifier', '==', sessionId).limit(1).get();
      if (!snap.empty) docId = snap.docs[0].id;
      else return true;
    }
    await this._col('sessions').doc(docId).update(fields);
    return true;
  }

  async checkSessionStatus(sessionId) {
    const sess = await this._findSessionByAnyId(sessionId);
    return sess ? sess.status : 'active';
  }

  async deleteSession(sessionId) {
    if (!this.isLive) {
      let sessions = StorageManager.get('db_sessions', []);
      sessions = sessions.filter(s => s.id !== sessionId && s.session_identifier !== sessionId);
      StorageManager.set('db_sessions', sessions);
      return true;
    }
    await this._col('sessions').doc(sessionId).delete();
    return true;
  }

  async clearAllSessions() {
    if (!this.isLive) {
      StorageManager.set('db_sessions', []);
      return true;
    }
    const snap = await this._col('sessions').get();
    const batch = this.db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return true;
  }

  /* ============================================================
     VIOLATIONS
  ============================================================ */
  async getAllViolations() {
    if (!this.isLive) return StorageManager.get('db_violations', []);
    return await this._getAllDocsCached('violations');
  }

  async deleteViolation(violationId) {
    if (!this.isLive) {
      let violations = StorageManager.get('db_violations', []);
      violations = violations.filter(v => v.id !== violationId);
      StorageManager.set('db_violations', violations);
      return true;
    }
    await this._col('violations').doc(violationId).delete();
    return true;
  }

  /* ============================================================
     PENGADUAN SISWA
  ============================================================ */
  async submitComplaint(data) {
    const clean = {
      suspected_name: String(data.suspected_name || '').trim().slice(0, 100),
      room: String(data.room || '').trim().slice(0, 50),
      description: String(data.description || '').trim().slice(0, 1000),
      status: 'baru'
    };
    if (!clean.suspected_name || !clean.room || !clean.description) {
      throw new Error('Semua kolom wajib diisi.');
    }

    if (!this.isLive) {
      const list = StorageManager.get('db_complaints', []);
      list.unshift({ id: `c_${Date.now()}`, ...clean, created_at: new Date().toISOString() });
      StorageManager.set('db_complaints', list);
      return true;
    }

    // created_at memakai waktu SERVER (tidak bisa dipalsukan dari perangkat siswa)
    await this._col('complaints').add({
      ...clean,
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    });
    return true;
  }

  _complaintTime(c) {
    const t = c && c.created_at;
    if (!t) return 0;
    if (typeof t.toMillis === 'function') return t.toMillis();
    const ms = new Date(t).getTime();
    return isNaN(ms) ? 0 : ms;
  }

  async getComplaints() {
    const list = this.isLive
      ? await this._getAllDocs('complaints')
      : StorageManager.get('db_complaints', []);
    list.sort((a, b) => this._complaintTime(b) - this._complaintTime(a));
    return list;
  }

  async updateComplaintStatus(id, status) {
    if (!this.isLive) {
      const list = StorageManager.get('db_complaints', []);
      const item = list.find(c => c.id === id);
      if (item) item.status = status;
      StorageManager.set('db_complaints', list);
      return true;
    }
    await this._col('complaints').doc(id).update({ status });
    return true;
  }

  async deleteComplaint(id) {
    if (!this.isLive) {
      StorageManager.set('db_complaints', StorageManager.get('db_complaints', []).filter(c => c.id !== id));
      return true;
    }
    await this._col('complaints').doc(id).delete();
    return true;
  }

  async deleteAllComplaints() {
    if (!this.isLive) {
      StorageManager.set('db_complaints', []);
      return true;
    }
    // Hapus per 400 dokumen (batas Firestore 500 operasi per batch)
    const snap = await this._col('complaints').get();
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = this.db.batch();
      docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    return true;
  }

  async clearAllViolations() {
    if (!this.isLive) {
      StorageManager.set('db_violations', []);
      return true;
    }
    const snap = await this._col('violations').get();
    const batch = this.db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return true;
  }
}

window.DB = new FirebaseService();
