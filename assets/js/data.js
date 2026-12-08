/* e-planner — lapisan data Supabase (menggantikan API PHP; nama rute tetap sama) */
(function () {
  'use strict';
  const EP = window.EP;
  const C = window.EP_CONFIG || {};
  if (!window.supabase || !C.url || !C.key) {
    EP.api = async () => { throw new Error('Konfigurasi Supabase belum diisi (assets/js/config.js).'); };
    return;
  }
  const sb = (EP.sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } }));

  const err = (e) => {
    if (!e) return null;
    const m = String(e.message || e);
    if (/Invalid login credentials/i.test(m)) return new Error('Email atau kata sandi salah.');
    if (/Email not confirmed/i.test(m)) return new Error('Email belum dikonfirmasi. Buka tautan konfirmasi yang dikirim ke email Anda.');
    if (/row-level security|permission denied/i.test(m)) return new Error('Anda tidak berwenang untuk aksi ini.');
    if (/JWT|session/i.test(m)) { EP.showLogin && EP.showLogin('Sesi berakhir. Silakan masuk kembali.'); return new Error('Sesi berakhir.'); }
    return new Error(m);
  };
  const q = async (p) => { const { data, error } = await p; if (error) throw err(error); return data; };
  const all = async (table, order) => { // baca seluruh baris (melewati batas 1000 baris PostgREST)
    const out = [], size = 1000;
    for (let from = 0; ; from += size) {
      const rows = await q(sb.from(table).select('*').order(order || 'id').range(from, from + size - 1));
      out.push(...rows);
      if (rows.length < size) return out;
    }
  };
  const nul = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());

  async function profile() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const p = await q(sb.from('ep_profiles').select('*').eq('id', user.id).maybeSingle());
    if (!p) return { pending: true, email: user.email };
    if (!p.aktif) return { pending: true, email: user.email };
    return { id: p.id, username: p.email, nama: p.nama || p.email, jabatan: p.jabatan, role: p.role };
  }
  async function settings() {
    const rows = await q(sb.from('ep_settings').select('k,v'));
    const s = {}; rows.forEach((r) => (s[r.k] = r.v)); return s;
  }
  async function logx(aksi, detail) {
    try {
      const { data: { user } } = await sb.auth.getUser();
      await sb.from('ep_log').insert({ user_id: user.id, username: user.email, aksi, detail: detail ? String(detail).slice(0, 500) : null });
    } catch (_) { /* log tidak kritis */ }
  }
  const pendingMsg = 'Akun Anda belum diaktifkan. Minta administrator e-planner mengaktifkan dan memberi peran.';

  // Ubah daftar datar (cadangan JSON) menjadi pohon untuk RPC
  function toTree(nodes, inds) {
    const byParent = new Map(), indBy = new Map();
    inds.forEach((i) => { if (!indBy.has(i.node_id)) indBy.set(i.node_id, []); indBy.get(i.node_id).push(i); });
    nodes.forEach((n) => { const k = n.parent_id == null ? 'root' : n.parent_id; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(n); });
    const mk = (k) => (byParent.get(k) || []).map((n) => ({
      level: n.level, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu || {}, urutan: n.urutan, catatan: n.catatan,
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

  const R = {
    async me() {
      const u = await profile();
      let s = {};
      try { s = await settings(); } catch (_) { }
      if (u && u.pending) return { ok: true, user: null, pending: pendingMsg, settings: s };
      return { ok: true, user: u, settings: s };
    },
    async login(b) {
      const { error } = await sb.auth.signInWithPassword({ email: String(b.username || '').trim(), password: b.password || '' });
      if (error) throw err(error);
      const u = await profile();
      if (!u || u.pending) { await sb.auth.signOut(); throw new Error(pendingMsg); }
      await sb.rpc('ep_touch_login');
      logx('login');
      return { ok: true, user: u, settings: await settings() };
    },
    async register(b) {
      const email = String(b.email || '').trim();
      if ((b.password || '').length < 8) throw new Error('Kata sandi minimal 8 karakter.');
      const { data, error } = await sb.auth.signUp({ email, password: b.password, options: { data: { nama: b.nama || '' }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw err(error);
      await sb.auth.signOut();
      return { ok: true, confirm: !data.session };
    },
    async logout() { await sb.auth.signOut(); return { ok: true }; },
    async data() {
      const [nodes, ind, s] = await Promise.all([all('ep_nodes'), all('ep_indikator'), settings()]);
      let master = null; try { master = await all('ep_master'); } catch (_) { master = null; } // null = tabel master belum dibuat
      nodes.forEach((n) => { n.pagu = n.pagu || {}; });
      ind.forEach((i) => { i.targets = i.targets || {}; });
      return { ok: true, nodes, indikator: ind, settings: s, master };
    },
    async node_save(b) {
      const row = {
        parent_id: b.parent_id ? +b.parent_id : null, level: b.level, kode: nul(b.kode), nomenklatur: nul(b.nomenklatur),
        kinerja: nul(b.kinerja), pj: nul(b.pj), pagu: b.pagu || {}, urutan: +b.urutan || 0, catatan: nul(b.catatan)
      };
      if (!row.kinerja) throw new Error('Pernyataan kinerja wajib diisi.');
      let id = b.id;
      if (id) await q(sb.from('ep_nodes').update(row).eq('id', id));
      else id = (await q(sb.from('ep_nodes').insert(row).select('id').single())).id;
      logx(b.id ? 'ubah_node' : 'tambah_node', `#${id} ${row.kinerja}`);
      return { ok: true, id };
    },
    async node_delete(b) { await q(sb.from('ep_nodes').delete().eq('id', b.id)); logx('hapus_node', '#' + b.id); return { ok: true }; },
    async ind_save(b) {
      const row = {
        node_id: +b.node_id, nama: nul(b.nama), satuan: nul(b.satuan), jenis: ['impact', 'outcome', 'output'].includes(b.jenis) ? b.jenis : null,
        baseline: nul(b.baseline), targets: b.targets || {}, formula: nul(b.formula), sumber_data: nul(b.sumber_data), urutan: +b.urutan || 0
      };
      if ('metode' in b) row.metode = nul(b.metode);
      if (!row.nama) throw new Error('Nama indikator wajib diisi.');
      let id = b.id;
      if (id) await q(sb.from('ep_indikator').update(row).eq('id', id));
      else id = (await q(sb.from('ep_indikator').insert(row).select('id').single())).id;
      return { ok: true, id };
    },
    async master_save(b) {
      const row = { level: b.level, kode: nul(b.kode), nomenklatur: nul(b.nomenklatur) };
      if (!['program', 'kegiatan', 'subkegiatan'].includes(row.level) || !row.kode || !row.nomenklatur) throw new Error('Level, kode, dan nomenklatur wajib diisi.');
      if (b.id) await q(sb.from('ep_master').update(row).eq('id', b.id));
      else await q(sb.from('ep_master').upsert(row, { onConflict: 'level,kode' }));
      return { ok: true };
    },
    async master_delete(b) { await q(sb.from('ep_master').delete().eq('id', b.id)); return { ok: true }; },
    async master_import(b) {
      const rows = (b.rows || []).filter((r) => r.kode && r.nomenklatur && ['program', 'kegiatan', 'subkegiatan'].includes(r.level));
      for (let i = 0; i < rows.length; i += 500) await q(sb.from('ep_master').upsert(rows.slice(i, i + 500), { onConflict: 'level,kode' }));
      return { ok: true, n: rows.length };
    },
    async ind_delete(b) { await q(sb.from('ep_indikator').delete().eq('id', b.id)); return { ok: true }; },
    async settings_save(b) {
      const pa = +b.periode_awal, pz = +b.periode_akhir, ta = +b.tahun_aktif;
      if (pa < 2000 || pz < pa || pz - pa > 9) throw new Error('Periode tidak valid (maks. 10 tahun).');
      if (ta < pa || ta > pz) throw new Error('Tahun aktif harus berada dalam periode.');
      const rows = ['nama_instansi', 'nama_pemda', 'periode_awal', 'periode_akhir', 'tahun_aktif', 'dokumen'].filter((k) => k in b).map((k) => ({ k, v: String(b[k]).trim() }));
      await q(sb.from('ep_settings').upsert(rows));
      logx('ubah_pengaturan');
      return { ok: true, settings: await settings() };
    },
    async data_reset(b) {
      const tree = b.mode === 'contoh' ? (window.EP_SEED || []) : [];
      await q(sb.rpc('ep_replace_all', { p_tree: tree, p_data_contoh: b.mode === 'contoh' ? '1' : '0' }));
      logx('reset_data', b.mode);
      return { ok: true };
    },
    async import(b) {
      if (!Array.isArray(b.nodes) || !Array.isArray(b.indikator)) throw new Error('Berkas cadangan tidak valid.');
      const n = await q(sb.rpc('ep_replace_all', { p_tree: toTree(b.nodes, b.indikator), p_data_contoh: '0' }));
      logx('impor_data', n + ' node');
      return { ok: true, nodes: n };
    },
    async import_renaksi(b) {
      const tahun = String(b.tahun || EP.state.year);
      const existing = new Map();
      EP.flat((n) => n.level === 'subkegiatan').forEach((n) => existing.set(EP.normName(EP.title(n)), n.id));
      let nRa = 0; const created = [];
      const ind = (nama, target, jenis) => { if (!nul(nama)) return []; const [tv, sat] = splitUnit(target); return [{ nama: nama.trim(), satuan: sat, jenis, targets: { [tahun]: tv }, urutan: 1 }]; };
      const items = b.subs.filter((s) => nul(s.nama)).map((s) => {
        // Rencana aksi langsung di bawah sub kegiatan
        const ras = s.ras.filter((ra) => nul(ra.ra) || nul(ra.ind)).map((ra, j) => {
          nRa++;
          return { level: 'rencana_aksi', kinerja: nul(ra.ra) || '(Uraian rencana aksi belum diisi)', urutan: j + 1, catatan: nul(ra.dssd) ? 'DSSD: ' + ra.dssd.trim() : null, inds: ind(ra.ind, ra.target, 'output') };
        });
        const sid = existing.get(EP.normName(s.nama));
        if (!sid) created.push(s.nama);
        return { sub_id: sid || null, sub: { nomenklatur: s.nama.trim(), kinerja: nul(s.kin) || s.nama.trim(), indikator: nul(s.ind) }, ras };
      });
      const r = await q(sb.rpc('ep_import_renaksi', { p_items: items.filter((it) => it.sub_id) }));
      logx('impor_renaksi', `${r.matched} sub kegiatan, ${nRa} RA`);
      return { ok: true, matched: r.matched, created, ra: nRa };
    },
    async users() {
      const rows = await q(sb.from('ep_profiles').select('*').order('created_at'));
      return { ok: true, users: rows.map((p) => ({ id: p.id, username: p.email, nama: p.nama, jabatan: p.jabatan, role: p.role, aktif: p.aktif ? 1 : 0, last_login: p.last_login ? new Date(p.last_login).toLocaleString('id-ID') : null })) };
    },
    async user_save(b) {
      if (b.id === EP.state.user.id && (b.role !== 'admin' || !b.aktif)) throw new Error('Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.');
      await q(sb.from('ep_profiles').update({ nama: nul(b.nama) || '', jabatan: nul(b.jabatan), role: b.role, aktif: !!b.aktif }).eq('id', b.id));
      logx('simpan_pengguna', b.username);
      return { ok: true };
    },
    async user_delete(b) { // dinonaktifkan (akun Supabase Auth tetap ada)
      if (b.id === EP.state.user.id) throw new Error('Tidak dapat menonaktifkan akun sendiri.');
      await q(sb.from('ep_profiles').update({ aktif: false }).eq('id', b.id));
      logx('nonaktifkan_pengguna', b.id);
      return { ok: true };
    },
    async password(b) {
      const { data: { user } } = await sb.auth.getUser();
      const { error } = await sb.auth.signInWithPassword({ email: user.email, password: b.lama || '' });
      if (error) throw new Error('Kata sandi lama salah.');
      if ((b.baru || '').length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');
      const r = await sb.auth.updateUser({ password: b.baru });
      if (r.error) throw err(r.error);
      logx('ganti_sandi');
      return { ok: true };
    },
    async log() {
      const rows = await q(sb.from('ep_log').select('at,username,aksi,detail').order('id', { ascending: false }).limit(200));
      return { ok: true, log: rows.map((l) => ({ ...l, at: new Date(l.at).toLocaleString('id-ID') })) };
    }
  };

  EP.api = async function (r, body) {
    if (!R[r]) throw new Error('Rute tidak dikenal: ' + r);
    return R[r](body || {});
  };
})();
