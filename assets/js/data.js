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
      if (master) { // indikator per master (tabel ep_master_ind); tanpa tabel itu daftar indikator kosong
        let mi = []; try { mi = await all('ep_master_ind', 'urutan'); } catch (_) { mi = []; }
        const by = new Map(); mi.forEach((i) => { if (!by.has(i.master_id)) by.set(i.master_id, []); by.get(i.master_id).push(i); });
        master.forEach((m) => { m.inds = by.get(m.id) || []; });
      }
      let pk = null, pkSub = null; try { [pk, pkSub] = await Promise.all([all('ep_pk', 'urutan'), all('ep_pk_sub', 'node_id')]); } catch (_) { pk = null; pkSub = null; } // null = tabel PK belum dibuat
      let pegawai = null; try { pegawai = await all('ep_pegawai', 'urutan'); } catch (_) { pegawai = null; } // null = tabel pegawai belum dibuat
      nodes.forEach((n) => { n.pagu = n.pagu || {}; if ('pagu_renja' in n) n.pagu_renja = n.pagu_renja || {}; });
      ind.forEach((i) => { i.targets = i.targets || {}; });
      return { ok: true, nodes, indikator: ind, settings: s, master, pk, pkSub, pegawai };
    },
    async node_save(b) {
      const row = {
        parent_id: b.parent_id ? +b.parent_id : null, level: b.level, kode: nul(b.kode), nomenklatur: nul(b.nomenklatur),
        kinerja: nul(b.kinerja), pj: nul(b.pj), pagu: b.pagu || {}, urutan: +b.urutan || 0, catatan: nul(b.catatan)
      };
      if (!row.kinerja) throw new Error('Pernyataan kinerja wajib diisi.');
      if ('pagu_renja' in b) row.pagu_renja = b.pagu_renja || {};
      if ('lokasi' in b) row.lokasi = nul(b.lokasi);
      if ('sumber_dana' in b) row.sumber_dana = nul(b.sumber_dana);
      if ('volume' in b) { const v = parseFloat(String(b.volume == null ? '' : b.volume).replace(/\./g, '').replace(',', '.')); row.volume = isNaN(v) ? null : v; }
      if ('satuan' in b) row.satuan = nul(b.satuan);
      let id = b.id;
      if (id) await q(sb.from('ep_nodes').update(row).eq('id', id));
      else id = (await q(sb.from('ep_nodes').insert(row).select('id').single())).id;
      logx(b.id ? 'ubah_node' : 'tambah_node', `#${id} ${row.kinerja}`);
      return { ok: true, id };
    },
    async node_pj_set(b) { await q(sb.from('ep_nodes').update({ pj: nul(b.pj) }).eq('id', +b.id)); logx('ubah_pj', '#' + b.id); return { ok: true }; },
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
    async pk_save(b) {
      const f = ['tahun', 'urutan', 'lampiran', 'unit', 'p1_nama', 'p1_nip', 'p1_pangkat', 'p1_jabatan', 'atasan_id', 'p1_pegawai_id', 'p2_pegawai_id', 'p2_nama', 'p2_nip', 'p2_pangkat', 'p2_jabatan', 'sasaran_label', 'tanggal'];
      const row = {};
      f.forEach((k) => { if (k in b) row[k] = ['tahun', 'urutan'].includes(k) ? +b[k] || 0 : ['atasan_id', 'p1_pegawai_id', 'p2_pegawai_id'].includes(k) ? (b[k] ? +b[k] : null) : nul(b[k]); });
      if ('tampil_anggaran' in b) row.tampil_anggaran = !!b.tampil_anggaran;
      if (!b.id && (!row.p1_nama || !row.p1_jabatan)) throw new Error('Nama dan jabatan pihak pertama wajib diisi.');
      let id = b.id;
      if (id) await q(sb.from('ep_pk').update(row).eq('id', id));
      else id = (await q(sb.from('ep_pk').insert(row).select('id').single())).id;
      logx(b.id ? 'ubah_pk' : 'tambah_pk', `#${id} ${row.p1_jabatan || ''}`);
      return { ok: true, id };
    },
    async pegawai_save(b) {
      const row = { nama: nul(b.nama), nip: nul(b.nip), pangkat: nul(b.pangkat), jabatan: nul(b.jabatan), urutan: +b.urutan || 0, aktif: b.aktif !== false };
      ['golongan', 'sub_unit', 'no_hp', 'email', 'ket'].forEach((k) => { if (k in b) row[k] = nul(b[k]); });
      if (!row.nama || !row.jabatan) throw new Error('Nama dan jabatan wajib diisi.');
      let id = b.id;
      if (id) await q(sb.from('ep_pegawai').update(row).eq('id', id));
      else id = (await q(sb.from('ep_pegawai').insert(row).select('id').single())).id;
      logx(b.id ? 'ubah_pegawai' : 'tambah_pegawai', `#${id} ${row.nama}`);
      return { ok: true, id };
    },
    // Impor massal dari Excel: cocokkan berdasarkan NIP (bila ada), selain itu nama; selebihnya ditambahkan
    async pegawai_import(b) {
      const rows = b.rows || [], ex = await all('ep_pegawai', 'urutan');
      const byNip = new Map(ex.filter((x) => x.nip).map((x) => [x.nip, x])), byNama = new Map(ex.map((x) => [String(x.nama || '').toLowerCase(), x]));
      const baru = []; let upd = 0, urut = ex.reduce((a, x) => Math.max(a, x.urutan || 0), 0);
      for (const r of rows) {
        const row = { nama: nul(r.nama), nip: nul(r.nip), pangkat: nul(r.pangkat), golongan: nul(r.golongan), jabatan: nul(r.jabatan), sub_unit: nul(r.sub_unit), no_hp: nul(r.no_hp), email: nul(r.email), ket: nul(r.ket) };
        if (!row.nama) continue; if (!row.jabatan) row.jabatan = '-';
        const o = (row.nip && byNip.get(row.nip)) || byNama.get(row.nama.toLowerCase());
        if (o) { await q(sb.from('ep_pegawai').update(row).eq('id', o.id)); upd++; }
        else baru.push(Object.assign(row, { urutan: r.urutan || ++urut, aktif: true }));
      }
      for (let i = 0; i < baru.length; i += 100) await q(sb.from('ep_pegawai').insert(baru.slice(i, i + 100)));
      logx('impor_pegawai', `${baru.length} baru, ${upd} diperbarui`);
      return { ok: true, baru: baru.length, diperbarui: upd };
    },
    async pegawai_delete(b) { await q(sb.from('ep_pegawai').delete().eq('id', b.id)); logx('hapus_pegawai', '#' + b.id); return { ok: true }; },
    async pk_delete(b) { await q(sb.from('ep_pk').delete().eq('id', b.id)); logx('hapus_pk', '#' + b.id); return { ok: true }; },
    // Menetapkan sub kegiatan pada sebuah PK (mengambil alih dari PK lain pada tahun yang sama)
    async pk_subs_set(b) {
      const ids = (b.node_ids || []).map(Number), tahun = +b.tahun;
      await q(sb.from('ep_pk_sub').delete().eq('pk_id', b.pk_id));
      if (ids.length) {
        await q(sb.from('ep_pk_sub').delete().eq('tahun', tahun).in('node_id', ids));
        await q(sb.from('ep_pk_sub').insert(ids.map((node_id) => ({ pk_id: b.pk_id, node_id, tahun }))));
      }
      return { ok: true };
    },
    async master_save(b) {
      const row = { id: b.id || null, level: b.level, kode: nul(b.kode), nomenklatur: nul(b.nomenklatur), pj: nul(b.pj) };
      if (!['program', 'kegiatan', 'subkegiatan'].includes(row.level) || !row.kode || !row.nomenklatur) throw new Error('Level, kode, dan nomenklatur wajib diisi.');
      const inds = Array.isArray(b.inds) ? b.inds.filter((i) => nul(i.nama)).map((i) => ({ nama: nul(i.nama), satuan: nul(i.satuan), jenis: i.jenis || null, formula: nul(i.formula) })) : null;
      const id = await q(sb.rpc('ep_master_save', { p_row: row, p_inds: inds }));
      logx(b.id ? 'ubah_master' : 'tambah_master', row.kode);
      return { ok: true, id };
    },
    async master_delete(b) { await q(sb.from('ep_master').delete().eq('id', b.id)); logx('hapus_master', '#' + b.id); return { ok: true }; },
    // Impor Excel: kode yang ada diperbarui; indikatornya diganti hanya bila file memuat indikator untuk kode itu
    async master_import(b) {
      const rows = (b.rows || []).filter((r) => r.kode && r.nomenklatur && ['program', 'kegiatan', 'subkegiatan'].includes(r.level));
      const one = (r) => q(sb.rpc('ep_master_save', { p_row: { level: r.level, kode: r.kode, nomenklatur: r.nomenklatur, pj: nul(r.pj) }, p_inds: Array.isArray(r.inds) && r.inds.length ? r.inds : null }));
      for (let i = 0; i < rows.length; i += 8) await Promise.all(rows.slice(i, i + 8).map(one));
      logx('impor_master', rows.length + ' baris');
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
      let nRa = 0;
      const ind = (nama, target, jenis) => { if (!nul(nama)) return []; const [tv, sat] = splitUnit(target); return [{ nama: nama.trim(), satuan: sat, jenis, targets: { [tahun]: tv }, urutan: 1 }]; };
      const items = b.subs.map((s) => {
        const ras = s.ras.filter((ra) => nul(ra.ra) || nul(ra.ind)).map((ra, j) => {
          nRa++;
          return { level: 'rencana_aksi', kinerja: nul(ra.ra) || '(Uraian rencana aksi belum diisi)', urutan: j + 1, catatan: nul(ra.dssd) ? 'DSSD: ' + ra.dssd.trim() : null, inds: ind(ra.ind, ra.target, 'output') };
        });
        return { sub_id: s.sid, ras };
      });
      const r = await q(sb.rpc('ep_import_renaksi', { p_items: items }));
      logx('impor_renaksi', `${r.matched} sub kegiatan, ${nRa} RA`);
      return { ok: true, matched: r.matched, ra: nRa };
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
