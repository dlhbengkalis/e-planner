<?php
declare(strict_types=1);

/**
 * DATA CONTOH pohon kinerja DLH (ilustratif, bisa diedit/dihapus dari menu Pengaturan).
 * Kode & nomenklatur program/kegiatan/sub kegiatan WAJIB diverifikasi dengan
 * Kepmendagri 900.1.15.5-1317/2023 beserta perubahannya dan data SIPD.
 * Angka baseline, target, dan pagu hanya contoh — bukan data resmi.
 */

function ep_seed_tree(): array
{
    $Y = [2025, 2026, 2027, 2028, 2029];
    // helper: indikator [nama, satuan, jenis, baseline, [target 2025..2029]]
    $n = function (string $level, ?string $kode, ?string $nom, string $kinerja, ?string $pj, array $ind = [], array $paguJuta = [], array $children = []) {
        return compact('level', 'kode', 'nom', 'kinerja', 'pj', 'ind', 'paguJuta', 'children');
    };

    return [
      $n('visi', null, null,
        '[CONTOH] Visi Kepala Daerah dalam RPJMD Kabupaten Bengkalis 2025–2029 — ganti dengan rumusan resmi',
        'Bupati Bengkalis', [], [],
        [
         $n('misi', null, null,
          '[CONTOH] Misi yang memuat pembangunan berkelanjutan dan berwawasan lingkungan — ganti dengan rumusan resmi',
          'Bupati Bengkalis', [], [],
          [
           $n('tujuan_rpjmd', null, null,
            'Meningkatkan kualitas lingkungan hidup dan ketahanan terhadap perubahan iklim',
            'Pemerintah Kabupaten (acuan RPJMD)',
            [['Indeks Kualitas Lingkungan Hidup (IKLH) Kabupaten', 'indeks', 'impact', '70,12', ['70,50', '71,00', '71,50', '72,00', '72,50']]],
            [],
            [
        $n('sasaran_rpjmd', null, null,
            'Meningkatnya kualitas lingkungan hidup dan pengelolaan sampah yang berkelanjutan',
            'Pemerintah Kabupaten (acuan RPJMD)',
            [
                ['Indeks Kualitas Lingkungan Hidup (IKLH) Kabupaten', 'indeks', 'impact', '70,12', ['70,50', '71,00', '71,50', '72,00', '72,50']],
                ['Persentase sampah terkelola', '%', 'outcome', '60,5', ['63', '66', '69', '72', '75']],
            ],
            [],
            [
                $n('tujuan', null, null, 'Meningkatkan kualitas lingkungan hidup', 'Kepala Dinas',
                    [['Indeks Kualitas Lingkungan Hidup (IKLH)', 'indeks', 'impact', '70,12', ['70,50', '71,00', '71,50', '72,00', '72,50']]],
                    [],
                    [
                        $n('sasaran', null, null, 'Meningkatnya kualitas air, udara, dan tutupan lahan', 'Kepala Dinas',
                            [
                                ['Indeks Kualitas Air (IKA)', 'indeks', 'outcome', '52,40', ['53,00', '53,50', '54,00', '54,50', '55,00']],
                                ['Indeks Kualitas Udara (IKU)', 'indeks', 'outcome', '88,10', ['88,30', '88,50', '88,70', '88,90', '89,10']],
                                ['Indeks Kualitas Tutupan Lahan (IKTL)', 'indeks', 'outcome', '58,20', ['58,40', '58,60', '58,80', '59,00', '59,20']],
                            ],
                            [],
                            [
                                $n('program', '2.11.02', 'Program Perencanaan Lingkungan Hidup',
                                    'Meningkatnya integrasi pertimbangan lingkungan hidup dalam kebijakan, rencana, dan program daerah',
                                    'Kepala Bidang Tata Lingkungan',
                                    [['Persentase rekomendasi KLHS/RPPLH yang terintegrasi dalam KRP daerah', '%', 'outcome', '40', ['50', '60', '70', '80', '90']]],
                                    [],
                                    [
                                        $n('kegiatan', '2.11.02.1.01', 'Rencana Perlindungan dan Pengelolaan Lingkungan Hidup (RPPLH) Kabupaten/Kota',
                                            'Tersedianya RPPLH Kabupaten sebagai acuan perlindungan dan pengelolaan LH', 'Kepala Seksi Perencanaan LH',
                                            [['Persentase tahapan penyusunan RPPLH yang diselesaikan', '%', 'output', '0', ['20', '100', '100', '100', '100']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.02.1.01.0001', 'Penyusunan RPPLH Kabupaten/Kota',
                                                    'Tersusunnya dokumen RPPLH Kabupaten', 'Kepala Seksi Perencanaan LH',
                                                    [['Jumlah dokumen RPPLH yang disusun', 'dokumen', 'output', '0', ['0', '1', '0', '0', '0']]],
                                                    [75, 450, 0, 0, 0]),
                                            ]),
                                        $n('kegiatan', '2.11.02.1.02', 'Penyelenggaraan KLHS Kabupaten/Kota',
                                            'Terselenggaranya KLHS untuk KRP yang berpotensi menimbulkan dampak/risiko LH', 'Kepala Seksi Kajian Dampak LH',
                                            [['Persentase KRP prioritas yang dilengkapi KLHS', '%', 'output', '50', ['60', '70', '80', '90', '100']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.02.1.02.0001', 'Pembuatan dan Pelaksanaan KLHS untuk KRP Kabupaten/Kota yang Berpotensi Menimbulkan Dampak dan/atau Risiko Lingkungan Hidup',
                                                    'Tersusunnya dokumen KLHS', 'Kepala Seksi Kajian Dampak LH',
                                                    [['Jumlah dokumen KLHS yang disusun/divalidasi', 'dokumen', 'output', '1', ['1', '2', '1', '1', '1']]],
                                                    [250, 300, 250, 250, 250]),
                                            ]),
                                    ]),
                                $n('program', '2.11.03', 'Program Pengendalian Pencemaran dan/atau Kerusakan Lingkungan Hidup',
                                    'Terkendalinya pencemaran dan kerusakan lingkungan hidup',
                                    'Kepala Bidang Pengendalian Pencemaran dan Kerusakan LH',
                                    [['Persentase sumber pencemar yang memenuhi baku mutu', '%', 'outcome', '62', ['65', '68', '71', '74', '77']]],
                                    [],
                                    [
                                        $n('kegiatan', '2.11.03.1.01', 'Pencegahan Pencemaran dan/atau Kerusakan Lingkungan Hidup',
                                            'Terpantaunya kualitas air dan udara secara berkala', 'Kepala Seksi Pemantauan LH',
                                            [['Persentase titik pantau yang dipantau sesuai jadwal', '%', 'output', '80', ['85', '90', '95', '100', '100']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.03.1.01.0001', 'Pelaksanaan Pemantauan Kualitas Lingkungan',
                                                    'Terlaksananya pemantauan kualitas air sungai, air laut, dan udara', 'Kepala Seksi Pemantauan LH',
                                                    [['Jumlah titik pantau kualitas air dan udara', 'titik', 'output', '36', ['40', '44', '48', '52', '56']]],
                                                    [420, 480, 520, 560, 600]),
                                            ]),
                                        $n('kegiatan', '2.11.03.1.03', 'Pemulihan Pencemaran dan/atau Kerusakan Lingkungan Hidup',
                                            'Pulihnya lahan dan media lingkungan yang tercemar/rusak', 'Kepala Seksi Pemulihan LH',
                                            [['Persentase luas lahan kritis yang dipulihkan', '%', 'output', '5', ['7', '9', '11', '13', '15']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.03.1.03.0001', 'Pelaksanaan Pemulihan Pencemaran dan/atau Kerusakan Lingkungan Hidup',
                                                    'Terlaksananya pemulihan lahan terdegradasi', 'Kepala Seksi Pemulihan LH',
                                                    [['Luas lahan terdegradasi yang dipulihkan', 'Ha', 'output', '10', ['12', '15', '18', '20', '22']]],
                                                    [200, 0, 250, 250, 300]),
                                            ]),
                                    ]),
                                $n('program', '2.11.06', 'Program Pembinaan dan Pengawasan terhadap Izin Lingkungan dan Izin Perlindungan dan Pengelolaan Lingkungan Hidup (PPLH)',
                                    'Meningkatnya ketaatan usaha/kegiatan terhadap persetujuan lingkungan',
                                    'Kepala Bidang Penaatan dan Peningkatan Kapasitas LH',
                                    [['Jumlah usaha/kegiatan yang diawasi', 'usaha', 'output', '40', ['45', '50', '55', '60', '65']]],
                                    [],
                                    [
                                        $n('kegiatan', '2.11.06.1.01', 'Pembinaan dan Pengawasan terhadap Usaha dan/atau Kegiatan yang Izin Lingkungan dan Izin PPLH diterbitkan oleh Pemerintah Daerah Kabupaten/Kota',
                                            'Terlaksananya pengawasan ketaatan usaha/kegiatan', 'Kepala Seksi Penaatan Hukum LH',
                                            [['Persentase usaha/kegiatan wajib awas yang diawasi', '%', 'output', '70', ['75', '80', '85', '90', '95']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.06.1.01.0002', 'Pengawasan Usaha dan/atau Kegiatan yang Izin Lingkungan dan Izin PPLH diterbitkan oleh Pemerintah Daerah Kabupaten/Kota',
                                                    'Terlaksananya pengawasan lapangan usaha/kegiatan', 'Kepala Seksi Penaatan Hukum LH',
                                                    [['Jumlah usaha/kegiatan yang diawasi', 'usaha', 'output', '40', ['45', '50', '55', '60', '65']]],
                                                    [310, 340, 360, 380, 400]),
                                            ]),
                                    ]),
                            ]),
                        $n('sasaran', null, null, 'Meningkatnya kinerja pengelolaan sampah', 'Kepala Dinas',
                            [
                                ['Persentase sampah terkelola (pengurangan dan penanganan)', '%', 'outcome', '60,5', ['63', '66', '69', '72', '75']],
                            ],
                            [],
                            [
                                $n('program', '2.11.11', 'Program Pengelolaan Persampahan',
                                    'Meningkatnya pengurangan dan penanganan sampah rumah tangga dan sejenis sampah rumah tangga',
                                    'Kepala Bidang Pengelolaan Sampah dan Limbah B3',
                                    [
                                        ['Persentase pengurangan sampah', '%', 'outcome', '14,2', ['16', '18', '20', '22', '25']],
                                        ['Persentase penanganan sampah', '%', 'outcome', '46,3', ['47', '48', '49', '50', '50']],
                                    ],
                                    [],
                                    [
                                        $n('kegiatan', '2.11.11.1.01', 'Pengelolaan Sampah',
                                            'Meningkatnya cakupan layanan pengumpulan, pengangkutan, dan pemrosesan akhir sampah', 'Kepala Seksi Penanganan Sampah',
                                            [['Persentase timbulan sampah yang terangkut ke TPA/TPST', '%', 'output', '42', ['44', '46', '48', '50', '52']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.11.1.01.0001', 'Penyusunan Kebijakan dan Strategi Kabupaten/Kota dalam Pengelolaan Sampah Rumah Tangga dan Sampah Sejenis Sampah Rumah Tangga',
                                                    'Tersusunnya Jakstrada pengelolaan sampah', 'Kepala Seksi Pengurangan Sampah',
                                                    [['Jumlah dokumen Jakstrada', 'dokumen', 'output', '0', ['1', '0', '0', '0', '0']]],
                                                    [150, 0, 0, 0, 0]),
                                                $n('subkegiatan', '2.11.11.1.01.0003', 'Penyediaan Sarana dan Prasarana Pengelolaan Sampah',
                                                    'Tersedianya sarana dan prasarana pengelolaan sampah', 'Kepala Seksi Sarana dan Prasarana',
                                                    [['Jumlah sarana dan prasarana pengelolaan sampah yang disediakan', 'unit', 'output', '6', ['8', '10', '10', '12', '12']]],
                                                    [2500, 3000, 3200, 3400, 3500]),
                                                $n('subkegiatan', '2.11.11.1.01.0006', 'Penanganan Sampah dengan Melakukan Pemilahan, Pengumpulan, Pengangkutan, Pengolahan, dan Pemrosesan Akhir',
                                                    'Tertanganinya sampah rumah tangga dan sejenis sampah rumah tangga', 'Kepala Seksi Penanganan Sampah',
                                                    [['Jumlah sampah yang tertangani', 'ton/tahun', 'output', '38.500', ['40.000', '42.000', '44.000', '46.000', '48.000']]],
                                                    [9500, 10200, 10800, 11400, 12000]),
                                                $n('subkegiatan', '2.11.11.1.01.0007', 'Peningkatan Peran Serta Masyarakat dalam Pengelolaan Sampah (Bank Sampah)',
                                                    'Meningkatnya partisipasi masyarakat dalam pengurangan sampah', 'Kepala Seksi Pengurangan Sampah',
                                                    [['Jumlah bank sampah aktif yang dibina', 'unit', 'output', '45', ['55', '65', '75', '85', '95']]],
                                                    [180, 220, 250, 270, 300]),
                                            ]),
                                    ]),
                            ]),
                    ]),
                $n('tujuan', null, null, 'Meningkatkan akuntabilitas kinerja dan tata kelola Dinas Lingkungan Hidup', 'Kepala Dinas',
                    [['Nilai SAKIP Dinas Lingkungan Hidup', 'nilai', 'outcome', '68,50', ['70,00', '71,50', '73,00', '74,50', '76,00']]],
                    [],
                    [
                        $n('sasaran', null, null, 'Meningkatnya kualitas perencanaan, penganggaran, dan pelaporan kinerja', 'Sekretaris',
                            [['Nilai hasil evaluasi AKIP Perangkat Daerah', 'nilai', 'outcome', '68,50', ['70,00', '71,50', '73,00', '74,50', '76,00']]],
                            [],
                            [
                                $n('program', '2.11.01', 'Program Penunjang Urusan Pemerintahan Daerah Kabupaten/Kota',
                                    'Terselenggaranya dukungan manajemen dan tata kelola perangkat daerah yang akuntabel', 'Sekretaris',
                                    [['Persentase dokumen perencanaan dan pelaporan kinerja yang disampaikan tepat waktu', '%', 'outcome', '85', ['90', '95', '100', '100', '100']]],
                                    [],
                                    [
                                        $n('kegiatan', '2.11.01.2.01', 'Perencanaan, Penganggaran, dan Evaluasi Kinerja Perangkat Daerah',
                                            'Tersusunnya dokumen perencanaan, penganggaran, dan evaluasi kinerja', 'Kepala Subbagian Perencanaan',
                                            [['Persentase dokumen perencanaan dan evaluasi kinerja yang tersusun', '%', 'output', '100', ['100', '100', '100', '100', '100']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.01.2.01.0001', 'Penyusunan Dokumen Perencanaan Perangkat Daerah',
                                                    'Tersusunnya dokumen perencanaan PD', 'Kepala Subbagian Perencanaan',
                                                    [['Jumlah dokumen perencanaan perangkat daerah', 'dokumen', 'output', '4', ['5', '4', '4', '4', '4']]],
                                                    [120, 110, 115, 120, 125]),
                                                $n('subkegiatan', '2.11.01.2.01.0007', 'Evaluasi Kinerja Perangkat Daerah',
                                                    'Tersusunnya laporan evaluasi kinerja PD', 'Kepala Subbagian Perencanaan',
                                                    [['Jumlah laporan evaluasi kinerja perangkat daerah', 'laporan', 'output', '6', ['6', '6', '6', '6', '6']]],
                                                    [90, 95, 100, 105, 110]),
                                            ]),
                                        $n('kegiatan', '2.11.01.2.02', 'Administrasi Keuangan Perangkat Daerah',
                                            'Terpenuhinya hak keuangan ASN dan tertib administrasi keuangan', 'Kepala Subbagian Keuangan',
                                            [['Persentase pembayaran gaji dan tunjangan ASN tepat waktu', '%', 'output', '100', ['100', '100', '100', '100', '100']]],
                                            [],
                                            [
                                                $n('subkegiatan', '2.11.01.2.02.0001', 'Penyediaan Gaji dan Tunjangan ASN',
                                                    'Terbayarnya gaji dan tunjangan ASN', 'Kepala Subbagian Keuangan',
                                                    [['Jumlah orang yang menerima gaji dan tunjangan ASN', 'orang/bulan', 'output', '96', ['96', '98', '98', '100', '100']]],
                                                    [14200, 14800, 15300, 15800, 16300]),
                                            ]),
                                    ]),
                            ]),
                    ]),
            ]),
           ]),
          ]),
        ]),
    ];
}

function ep_seed(PDO $db): void
{
    $Y = [2025, 2026, 2027, 2028, 2029];
    $insNode = $db->prepare('INSERT INTO ep_nodes (parent_id, level, kode, nomenklatur, kinerja, pj, pagu, urutan, updated_by) VALUES (?,?,?,?,?,?,?,?,?)');
    $insInd = $db->prepare('INSERT INTO ep_indikator (node_id, nama, satuan, jenis, baseline, targets, urutan) VALUES (?,?,?,?,?,?,?)');

    require_once __DIR__ . '/renaksi.php';
    require_once __DIR__ . '/seed_renaksi.php';
    $renaksi = ep_seed_renaksi();
    $walk = function (array $nodes, ?int $parent) use (&$walk, $db, $insNode, $insInd, $Y, $renaksi) {
        foreach ($nodes as $i => $nd) {
            $pagu = null;
            if ($nd['paguJuta']) {
                $p = [];
                foreach ($Y as $k => $y) $p[(string)$y] = (float)($nd['paguJuta'][$k] ?? 0) * 1000000;
                $pagu = json_encode($p);
            }
            $insNode->execute([$parent, $nd['level'], $nd['kode'], $nd['nom'], $nd['kinerja'], $nd['pj'], $pagu, $i + 1, 'contoh']);
            $id = (int)$db->lastInsertId();
            foreach ($nd['ind'] as $j => $ind) {
                $t = [];
                foreach ($Y as $k => $y) $t[(string)$y] = $ind[4][$k] ?? '';
                $insInd->execute([$id, $ind[0], $ind[1], $ind[2], $ind[3], json_encode($t), $j + 1]);
            }
            $walk($nd['children'], $id);
            if ($nd['level'] === 'subkegiatan' && isset($renaksi[$nd['nom']])) ep_insert_renaksi($db, $id, $renaksi[$nd['nom']], '2026', 'contoh');
        }
    };
    $walk(ep_seed_tree(), null);
}
