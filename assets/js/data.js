/* e-planner — lapisan data: API PHP + MySQL di Hostinger (api/index.php). Nama rute & bentuk data sama dengan versi Supabase. */
(function () {
  'use strict';
  const EP = window.EP;
  const API = 'api/';

  async function call(r, body) {
    let res;
    try {
      res = await fetch(API + '?r=' + encodeURIComponent(r), {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-EP': '1' },
        body: JSON.stringify(body || {})
      });
    } catch (_) { throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.'); }
    let j = null;
    try { j = await res.json(); } catch (_) { j = null; }
    if (!res.ok || !j || j.ok === false) {
      const m = (j && j.error) || ('Kesalahan server (HTTP ' + res.status + ').');
      if (res.status === 401 && r !== 'login') { EP.showLogin && EP.showLogin('Sesi berakhir. Silakan masuk kembali.'); }
      throw new Error(m);
    }
    return j;
  }

  // Ubah daftar datar (cadangan JSON) menjadi pohon
  function toTree(nodes, inds) {
    const byParent = new Map(), indBy = new Map();
    inds.forEach((i) => { if (!indBy.has(i.node_id)) indBy.set(i.node_id, []); indBy.get(i.node_id).push(i); });
    nodes.forEach((n) => { const k = n.parent_id == null ? 'root' : n.parent_id; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(n); });
    const mk = (k) => (byParent.get(k) || []).map((n) => ({
      level: n.level, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu || {}, pagu_renja: n.pagu_renja || {},
      lokasi: n.lokasi, sumber_dana: n.sumber_dana, urutan: n.urutan, catatan: n.catatan,
      inds: (indBy.get(n.id) || []).map((i) => ({ nama: i.nama, satuan: i.satuan, jenis: i.jenis, baseline: i.baseline, targets: i.targets || {}, formula: i.formula, sumber_data: i.sumber_data, urutan: i.urutan })),
      children: mk(n.id)
    }));
    return mk('root');
  }
  // "1 dokumen" → [1, dokumen]; "100%" → [100, %]
  const splitUnit = (t) => {
    t = String(t || '').trim();
    const m = t.match(/^([\d.,]+)\s*(%|[A-Za-z][A-Za-z/ ]{0,40})$/);
    return m ? [m[1], m[2].trim()] : [t, null];
  };
  const nul = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
  const tgl = (s) => (s ? new Date(s).toLocaleString('id-ID') : null);

  const R = {
    async data() {
      const d = await call('data');
      d.nodes.forEach((n) => { n.pagu = n.pagu || {}; n.pagu_renja = n.pagu_renja || {}; });
      d.indikator.forEach((i) => { i.targets = i.targets || {}; });
      return d;
    },
    async data_reset(b) {
      const contoh = b.mode === 'contoh';
      await call('replace_all', { tree: contoh ? (window.EP_SEED || []) : [], data_contoh: contoh ? '1' : '0', aksi: 'reset_data', detail: b.mode });
      return { ok: true };
    },
    async import(b) {
      if (!Array.isArray(b.nodes) || !Array.isArray(b.indikator)) throw new Error('Berkas cadangan tidak valid.');
      const r = await call('replace_all', { tree: toTree(b.nodes, b.indikator), data_contoh: '0', aksi: 'impor_data' });
      return { ok: true, nodes: r.nodes };
    },
    async import_renaksi(b) {
      const tahun = String(b.tahun || EP.state.year);
      let nRa = 0;
      const ind = (nama, target, jenis) => { if (!nul(nama)) return []; const [tv, sat] = splitUnit(target); return [{ nama: nama.trim(), satuan: sat, jenis, targets: { [tahun]: tv }, urutan: 1 }]; };
      const items = b.subs.map((s) => {
        const ras = s.ras.filter((ra) => nul(ra.ra) || nul(ra.ind)).map((ra, j) => {
          nRa++;
          return { level: 'rencana_aksi', kinerja: nul(ra.ra) || '(Uraian rencana aksi belum diisi)', urutan: j + 1, catatan: nul(ra.dssd) ? 'DSSD: ' + ra.dssd.trim() : null, inds: ind(ra.ind, ra.target, 'output') };
        });
        return { sub_id: s.sid, ras };
      });
      const r = await call('import_renaksi', { items, n_ra: nRa });
      return { ok: true, matched: r.matched, ra: nRa };
    },
    async users() {
      const r = await call('users');
      r.users.forEach((u) => { u.last_login = tgl(u.last_login); });
      return r;
    },
    async user_save(b) {
      if (b.id === EP.state.user.id && (b.role !== 'admin' || !b.aktif)) throw new Error('Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.');
      return call('user_save', b);
    },
    async log() {
      const r = await call('log');
      r.log.forEach((l) => { l.at = tgl(l.at); });
      return r;
    }
  };

  EP.api = async function (r, body) {
    if (R[r]) return R[r](body || {});
    return call(r, body);
  };
})();
