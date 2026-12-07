<?php
declare(strict_types=1);

/** Normalisasi nama untuk mencocokkan sub kegiatan antar dokumen. */
function ep_norm(string $s): string
{
    $s = mb_strtolower($s);
    $s = str_replace(['kabupaten/kota', 'kab/kota', 'kab./kota'], 'kabkota', $s);
    $s = preg_replace('/[^a-z0-9]+/u', ' ', $s);
    return trim(preg_replace('/\s+/', ' ', $s));
}

/**
 * Menyisipkan PK dan Rencana Aksi di bawah satu sub kegiatan.
 * $pks = [ ['pernyataan','ind','target','ras'=>[ ['no','ra','ind','target','dssd'] ]] ]
 */
function ep_insert_renaksi(PDO $db, int $subId, array $pks, string $tahun, string $by): array
{
    $insN = $db->prepare('INSERT INTO ep_nodes (parent_id, level, kinerja, urutan, catatan, updated_by) VALUES (?,?,?,?,?,?)');
    $insI = $db->prepare('INSERT INTO ep_indikator (node_id, nama, satuan, jenis, targets, urutan) VALUES (?,?,?,?,?,1)');
    // "1 dokumen" → [1, dokumen]; "100%" → [100, %]; selain itu target dibiarkan utuh
    $split = function (string $t): array {
        $t = trim($t);
        if (preg_match('/^([\d.,]+)\s*(%|[A-Za-z][A-Za-z\/ ]{0,40})$/u', $t, $m)) return [$m[1], trim($m[2])];
        return [$t, null];
    };
    $cut = fn($v, $n) => mb_substr(trim((string)$v), 0, $n);
    $nPk = 0; $nRa = 0;
    foreach (array_values($pks) as $i => $pk) {
        $kin = $cut($pk['pernyataan'] ?? '', 1000) ?: '(Pernyataan PK belum diisi)';
        $insN->execute([$subId, 'pk', $kin, $i + 1, null, $by]);
        $pkId = (int)$db->lastInsertId(); $nPk++;
        if ($cut($pk['ind'] ?? '', 500) !== '') {
            [$tv, $sat] = $split($cut($pk['target'] ?? '', 60));
            $insI->execute([$pkId, $cut($pk['ind'], 500), $sat, 'outcome', json_encode([$tahun => $tv])]);
        }
        foreach (array_values($pk['ras'] ?? []) as $j => $ra) {
            $no = (int)preg_replace('/\D/', '', (string)($ra['no'] ?? '')) ?: $j + 1;
            $txt = $cut($ra['ra'] ?? '', 1000) ?: '(Uraian rencana aksi belum diisi)';
            $dssd = $cut($ra['dssd'] ?? '', 200);
            $insN->execute([$pkId, 'rencana_aksi', $txt, $no, $dssd !== '' ? 'DSSD: ' . $dssd : null, $by]);
            $raId = (int)$db->lastInsertId(); $nRa++;
            if ($cut($ra['ind'] ?? '', 500) !== '') {
                [$tv, $sat] = $split($cut($ra['target'] ?? '', 60));
                $insI->execute([$raId, $cut($ra['ind'], 500), $sat, 'output', json_encode([$tahun => $tv])]);
            }
        }
    }
    return [$nPk, $nRa];
}
