/**
 * PORTAL UJIAN MAN 3 HULU SUNGAI SELATAN
 * Realtime Monitoring & Violation Controller (v3.6 Update)
 * Remote Session Termination, Log Deletions, Date/Name Filters
 */

const MonitoringManager = {
  async init() {
    this.renderActiveSessionsTable();
    this.renderViolationsTable();
    this.setupRealtimeSync();
  },

  /* --------------------------------------------------------------------------
     LIVE SESSION MONITORING & REMOTE TERMINATION
  -------------------------------------------------------------------------- */
  /* ---------- ikon (sprite SVG di admin.html) ---------- */
  _icon(name) {
    return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  },

  /* Filter sumber sesi: null | app | app_lama | browser_pc | browser_mobile | unknown | outside */
  _sourceFilter: null,

  setSourceFilter(kind) {
    // klik chip yang sedang aktif = batalkan filter
    this._sourceFilter = (!kind || this._sourceFilter === kind) ? null : kind;
    this.renderActiveSessionsTable();
  },

  toggleOnlyNonApp() { this.setSourceFilter('outside'); },   // kompatibilitas

  _matchesFilter(sess) {
    const f = this._sourceFilter;
    if (!f) return true;
    const k = this._sourceKind(sess);
    if (f === 'outside') return k === 'browser_pc' || k === 'browser_mobile';
    return k === f;
  },

  /* Jenis sumber sesi: app | app_lama | browser_mobile | browser_pc | unknown */
  _sourceKind(sess) {
    if (sess.app_source === 'app') return 'app';
    if (sess.app_source === 'app_lama') return 'app_lama';
    if (sess.app_source === 'browser') {
      return /Mobile|Tablet/i.test(sess.device_type || '') ? 'browser_mobile' : 'browser_pc';
    }
    return 'unknown';
  },

  /* Chip ringkasan yang bisa diklik sebagai filter */
  _renderSourceSummary(all) {
    const el = document.getElementById('sessionSourceSummary');
    if (!el) return;
    if (!all.length) { el.innerHTML = ''; this._sourceFilter = null; return; }

    const c = { app: 0, app_lama: 0, browser_pc: 0, browser_mobile: 0, unknown: 0 };
    all.forEach(s => { c[this._sourceKind(s)]++; });
    const outside = c.browser_pc + c.browser_mobile;

    // filter yang sudah tidak punya data dilepas otomatis
    const f = this._sourceFilter;
    if (f && f !== 'outside' && !c[f] && f !== 'app') this._sourceFilter = null;
    if (f === 'outside' && !outside) this._sourceFilter = null;

    const chip = (key, tone, icon, label, n, title) => {
      const active = (this._sourceFilter === key) || (key === null && this._sourceFilter === null);
      const arg = key === null ? 'null' : `'${key}'`;
      return `<button type="button" class="src-chip t-${tone}${active ? ' active' : ''}" aria-pressed="${active}"
                title="${title}" onclick="MonitoringManager.setSourceFilter(${arg})">
                ${this._icon(icon)}<span>${label}</span><span class="n">${n}</span>
              </button>`;
    };

    const chips = [
      chip(null, 'all', 'list', 'Semua', all.length, 'Tampilkan semua sesi'),
      chip('app', 'success', 'smartphone', 'Aplikasi', c.app, 'Dibuka lewat Aplikasi Ujian')
    ];
    if (c.app_lama) chips.push(chip('app_lama', 'warning', 'alert', 'Lama', c.app_lama, 'Aplikasi versi lama (v1.1)'));
    if (c.browser_pc) chips.push(chip('browser_pc', 'neutral', 'monitor', 'PC', c.browser_pc, 'Komputer/laptop lewat browser'));
    if (c.browser_mobile) chips.push(chip('browser_mobile', 'danger', 'globe', 'HP/Tablet', c.browser_mobile, 'HP/tablet lewat browser, bukan aplikasi'));
    if (c.browser_pc && c.browser_mobile) chips.push(chip('outside', 'danger', 'ban', 'Luar aplikasi', outside, 'Semua sesi di luar aplikasi (PC + HP)'));
    if (c.unknown) chips.push(chip('unknown', 'neutral', 'minus', 'Tanpa data', c.unknown, 'Sesi yang dibuat sebelum fitur ini ada'));

    const warn = c.browser_mobile
      ? `<div class="src-warn">${this._icon('alert')}<span>${c.browser_mobile} sesi HP/tablet dibuka lewat browser. Lihat baris merah.</span></div>`
      : '';

    el.innerHTML = `<div class="src-chips">${chips.join('')}</div>${warn}`;
  },

  /* Perangkat: ikon + nama OS singkat */
  _deviceCell(sess) {
    const raw = sess.device_type || 'Desktop';
    const isMobile = /Mobile|Tablet/i.test(raw);
    const m = raw.match(/\(([^)]+)\)/);
    let os = m ? m[1] : raw.replace(/^(Mobile|Desktop|Tablet)\s*/i, '').trim();
    if (!os) os = isMobile ? 'HP' : 'PC';
    if (os.length > 12) os = os.slice(0, 11) + '…';
    return `<span class="badge badge-neutral mini-tag" title="${Utils.escapeHtml(raw)}">${this._icon(isMobile ? 'smartphone' : 'monitor')}${Utils.escapeHtml(os)}</span>`;
  },

  _shortBrowser(name) {
    const b = String(name || '').replace(/^(Google|Microsoft|Mozilla)\s+/i, '').trim();
    return b || 'Browser';
  },

  /* Cara membuka ujian: ikon + teks sangat singkat (keterangan lengkap di tooltip) */
  _appSourceBadge(sess) {
    const src = sess.app_source;
    if (src === 'app') {
      const v = sess.app_version ? `v${Utils.escapeHtml(sess.app_version)}` : 'Aplikasi';
      return `<span class="badge badge-success mini-tag" title="Dibuka lewat Aplikasi Ujian MAN 3 HSS">${this._icon('check')}${v}</span>`;
    }
    if (src === 'app_lama') {
      return `<span class="badge badge-warning mini-tag" title="Aplikasi versi lama (v1.1). Minta siswa memperbarui.">${this._icon('alert')}Lama</span>`;
    }
    if (src === 'browser') {
      const name = Utils.escapeHtml(this._shortBrowser(sess.browser));
      const isMobile = /Mobile|Tablet/i.test(sess.device_type || '');
      return isMobile
        ? `<span class="badge badge-danger mini-tag" title="HP/tablet yang membuka lewat browser, bukan aplikasi">${this._icon('globe')}${name}</span>`
        : `<span class="badge badge-neutral mini-tag" title="Komputer/laptop lewat browser">${this._icon('monitor')}${name}</span>`;
    }
    return `<span class="badge badge-neutral mini-tag mt-muted" title="Sesi dibuat sebelum fitur ini ada">${this._icon('minus')}Tanpa data</span>`;
  },

  _statusBadge(sess) {
    const b = (cls, text, title, dot) =>
      `<span class="badge ${cls} mini-tag" title="${title}">${dot ? `<span class="status-dot ${dot}"></span>` : ''}${text}</span>`;
    if (sess.status === 'terminated') return b('badge-danger', 'Dihentikan', 'Dihentikan paksa oleh proktor');
    if (sess.status === 'suspicious' || sess.violation_count >= 3) return b('badge-danger', 'Curiga', 'Banyak pelanggaran, mencurigakan', 'danger');
    if (sess.violation_count > 0) return b('badge-warning', 'Peringatan', `Ada ${sess.violation_count} pelanggaran`, 'warning');
    if (sess.status === 'completed') return b('badge-neutral', 'Selesai', 'Siswa sudah menyelesaikan ujian');
    if (sess.status === 'expired') return b('badge-neutral', 'Habis', 'Waktu ujian habis');
    return b('badge-success', 'Aktif', 'Sedang mengerjakan', 'active');
  },

  async renderActiveSessionsTable() {
    const tableBody = document.getElementById('activeSessionsTableBody');
    if (!tableBody) return;

    const allSessions = (await window.DB.getActiveSessions()) || [];
    tableBody.innerHTML = '';

    this._renderSourceSummary(allSessions);
    const sessions = allSessions.filter(s => this._matchesFilter(s));

    if (sessions.length === 0) {
      const msg = this._sourceFilter
        ? 'Tidak ada sesi pada kategori ini.'
        : 'Tidak ada sesi ujian yang tercatat saat ini.';
      tableBody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 2.5rem;" class="text-muted">${msg}</td></tr>`;
      return;
    }

    sessions.forEach((sess, idx) => {
      const isLive = sess.status === 'active' || sess.status === 'suspicious';
      const kind = this._sourceKind(sess);
      const name = Utils.escapeHtml(sess.student_name || 'Peserta Ujian');
      const exam = Utils.escapeHtml(sess.exam_title || 'Ujian');

      const row = document.createElement('tr');
      if (kind === 'browser_mobile') row.style.background = 'rgba(239, 68, 68, 0.09)';
      else if (kind === 'browser_pc') row.style.background = 'rgba(245, 158, 11, 0.09)';

      const actionMain = isLive
        ? `<button type="button" class="icon-btn danger" onclick="MonitoringManager.terminateSession('${sess.id}')" title="Keluarkan siswa dari ujian secara paksa" aria-label="Keluarkan siswa">${this._icon('ban')}</button>`
        : (sess.status === 'reset_by_admin'
          ? `<span class="badge badge-success mini-tag" title="Siswa sudah bisa masuk lagi">${this._icon('unlock')}Terbuka</span>`
          : `<button type="button" class="icon-btn primary" onclick="AdminController.unlockStudentSession('${sess.id}')" title="Buka kunci agar siswa bisa masuk lagi" aria-label="Buka kunci">${this._icon('unlock')}</button>`);

      row.innerHTML = `
        <td class="mon-idx">${idx + 1}</td>
        <td class="mon-who">
          <div class="mon-name" title="${name}">${name}</div>
          <div class="mon-num">${Utils.escapeHtml(sess.student_number || '-')}</div>
        </td>
        <td><span class="badge badge-accent mini-tag">${Utils.escapeHtml(sess.class_name || '-')}</span></td>
        <td><div class="mon-exam" title="${exam}">${exam}</div></td>
        <td class="mon-dev">${this._deviceCell(sess)}${this._appSourceBadge(sess)}</td>
        <td class="mon-time">${Utils.formatTime(sess.started_at)}</td>
        <td class="mon-time">${Utils.formatTime(sess.expires_at)}</td>
        <td style="text-align:center;">
          <span class="badge ${sess.violation_count > 0 ? 'badge-danger' : 'badge-neutral'} mini-tag" style="font-weight:800;">${sess.violation_count || 0}</span>
        </td>
        <td>${this._statusBadge(sess)}</td>
        <td>
          <div class="mon-actions">
            ${actionMain}
            <button type="button" class="icon-btn danger-soft" onclick="MonitoringManager.deleteSession('${sess.id}')" title="Hapus log sesi ini" aria-label="Hapus log sesi">${this._icon('trash')}</button>
          </div>
        </td>
      `;
      tableBody.appendChild(row);
    });
  },

  async terminateSession(sessionId) {
    if (!confirm('⚠️ KONFIRMASI PENGELUARAN SISWA:\nApakah Anda yakin ingin MENGELUARKAN PAKSA siswa ini dari ujian? Layar siswa akan langsung terkunci dan sesi ujian dihentikan.')) {
      return;
    }

    await window.DB.updateSessionStatus(sessionId, 'terminated');
    
    // Log termination event
    const sessions = await window.DB.getActiveSessions();
    const sess = sessions.find(s => s.id === sessionId);
    if (sess) {
      await window.DB.logViolation(sess.session_identifier, 'PROCTOR_FORCED_TERMINATION', {
        reason: 'Dihentikan secara paksa oleh Pengawas / Proktor.',
        admin_action: 'FORCE_EXIT'
      });
    }

    Utils.showToast('Siswa Dikeluarkan', 'Sesi ujian siswa telah dihentikan secara paksa.', 'error');
    this.renderActiveSessionsTable();
    this.renderViolationsTable();
    if (window.AdminController) {
      AdminController.refreshDashboardKPIs();
      AdminController.renderAttendanceTable();
    }
  },

  async deleteSession(sessionId) {
    if (!confirm('Hapus catatan log sesi ini?')) return;
    await window.DB.deleteSession(sessionId);
    Utils.showToast('Dihapus', 'Log sesi berhasil dihapus.', 'info');
    this.renderActiveSessionsTable();
    if (window.AdminController) {
      AdminController.refreshDashboardKPIs();
      AdminController.renderAttendanceTable();
    }
  },

  async clearAllSessions() {
    const sessions = await window.DB.getActiveSessions();
    if (!sessions.length) {
      Utils.showToast('Kosong', 'Log sesi memang sudah kosong.', 'info');
      return;
    }

    if (!confirm(`⚠️ PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA (${sessions.length}) log sesi siswa?`)) {
      return;
    }

    await window.DB.clearAllSessions();
    Utils.showToast('Dibersihkan', 'Seluruh log sesi ujian telah dihapus.', 'info');
    this.renderActiveSessionsTable();
    if (window.AdminController) {
      AdminController.refreshDashboardKPIs();
      AdminController.renderAttendanceTable();
    }
  },

  async markCompleted(sessionId) {
    await window.DB.updateSessionStatus(sessionId, 'completed');
    Utils.showToast('Status Diperbarui', 'Sesi ditandai selesai.', 'success');
    this.renderActiveSessionsTable();
  },

  /* --------------------------------------------------------------------------
     LOG PELANGGARAN SISWA (WITH DATE & NAME FILTERS AND DELETIONS)
  -------------------------------------------------------------------------- */
  async renderViolationsTable() {
    const tableBody = document.getElementById('violationsTableBody');
    if (!tableBody) return;

    const dateFilter = document.getElementById('violationDateFilter')?.value || '';
    const query = (document.getElementById('violationSearchInput')?.value || '').trim().toLowerCase();
    const severityFilter = document.getElementById('violationSeverityFilter')?.value || '';

    let violations = await window.DB.getAllViolations();

    if (dateFilter) {
      violations = violations.filter(v => {
        const vDate = new Date(v.event_time).toISOString().split('T')[0];
        return vDate === dateFilter;
      });
    }

    if (query) {
      violations = violations.filter(v => 
        (v.student_name || '').toLowerCase().includes(query) ||
        (v.student_number || '').toLowerCase().includes(query) ||
        (v.class_name || '').toLowerCase().includes(query) ||
        (v.event_type || '').toLowerCase().includes(query)
      );
    }

    if (severityFilter) {
      violations = violations.filter(v => (v.severity || '').toUpperCase().includes(severityFilter));
    }

    tableBody.innerHTML = '';

    if (!violations || violations.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2.5rem;" class="text-muted">Tidak ada catatan pelanggaran yang sesuai dengan filter.</td></tr>`;
      return;
    }

    violations.forEach((v, idx) => {
      let sevBadge = 'badge-warning';
      if (v.severity === 'CRITICAL' || v.severity === 'FINAL WARNING') sevBadge = 'badge-danger';
      else if (v.severity === 'INFO') sevBadge = 'badge-neutral';

      const d = new Date(v.event_time);
      const pad = (n) => String(n).padStart(2, '0');
      const dateFormatted = `${pad(d.getDate())}/${pad(d.getMonth()+1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

      let metaText = '';
      if (typeof v.metadata === 'object') {
        metaText = Object.entries(v.metadata || {}).map(([k, val]) => `${k}: ${val}`).join(' | ');
      } else {
        metaText = String(v.metadata || '-');
      }

      const row = document.createElement('tr');
      row.innerHTML = `
        <td style="text-align:center; font-weight:700; color:var(--text-subtle);">${idx + 1}</td>
        <td style="font-family: var(--font-mono); font-size: 0.825rem; white-space: nowrap;">${dateFormatted}</td>
        <td>
          <div style="font-weight: 800; color: var(--text-main);">${Utils.escapeHtml(v.student_name || 'Peserta Ujian')}</div>
          <div style="font-size: 0.775rem; font-family: var(--font-mono); color: var(--primary-700);">No: ${Utils.escapeHtml(v.student_number || '-')}</div>
        </td>
        <td><span class="badge badge-accent">${Utils.escapeHtml(v.class_name || '-')}</span></td>
        <td><code style="background:var(--bg-surface-muted); padding:0.2rem 0.4rem; border-radius:var(--radius-sm);">${Utils.escapeHtml(v.event_type)}</code></td>
        <td><span class="badge ${sevBadge}">${Utils.escapeHtml(v.severity)}</span></td>
        <td style="font-size: 0.8rem; color: var(--text-muted); max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${Utils.escapeHtml(metaText)}">
          ${Utils.escapeHtml(metaText || '-')}
        </td>
        <td>
          <button class="btn btn-sm btn-outline" style="color:var(--danger); border-color:var(--danger);" onclick="MonitoringManager.deleteViolation('${v.id}')" title="Hapus catatan pelanggaran ini">
            🗑️ Hapus
          </button>
        </td>
      `;
      tableBody.appendChild(row);
    });
  },

  async deleteViolation(violationId) {
    if (!confirm('Hapus catatan log pelanggaran ini?')) return;
    await window.DB.deleteViolation(violationId);
    Utils.showToast('Dihapus', 'Catatan pelanggaran telah dihapus.', 'info');
    this.renderViolationsTable();
    if (window.AdminController) AdminController.refreshDashboardKPIs();
  },

  async clearAllViolations() {
    const violations = await window.DB.getAllViolations();
    if (!violations.length) {
      Utils.showToast('Kosong', 'Log pelanggaran memang sudah kosong.', 'info');
      return;
    }

    if (!confirm(`⚠️ PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA (${violations.length}) log catatan pelanggaran?`)) {
      return;
    }

    await window.DB.clearAllViolations();
    Utils.showToast('Dibersihkan', 'Seluruh log pelanggaran telah dihapus.', 'info');
    this.renderViolationsTable();
    if (window.AdminController) AdminController.refreshDashboardKPIs();
  },

  resetViolationFilters() {
    const dateInput = document.getElementById('violationDateFilter');
    const searchInput = document.getElementById('violationSearchInput');
    const sevSelect = document.getElementById('violationSeverityFilter');

    if (dateInput) dateInput.value = '';
    if (searchInput) searchInput.value = '';
    if (sevSelect) sevSelect.value = '';

    this.renderViolationsTable();
  },

  setupRealtimeSync() {
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        const activeTab = document.querySelector('.sidebar-item.active')?.dataset.tab;
        if (activeTab === 'monitoring') this.renderActiveSessionsTable();
        if (activeTab === 'violations') this.renderViolationsTable();
      }
    }, 4000);
  }
};

window.MonitoringManager = MonitoringManager;
