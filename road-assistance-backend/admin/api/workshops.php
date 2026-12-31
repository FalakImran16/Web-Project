<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
$admin = rr_admin_require_auth();
$db = rr_admin_db();

$fetchAll = static function () use ($db): array {
    $res = $db->query('SELECT id, workshop_name, mechanic_name, cnic, phone, city, status, rating, disputes, completion_rate, created_at, updated_at FROM workshops ORDER BY updated_at DESC');
    $rows = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
    foreach ($rows as &$r) {
        $st = strtolower(trim((string)$r['status']));
        $r['verified'] = in_array($st, ['verified', 'approved'], true);
    }
    unset($r);
    return $rows;
};

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    rr_admin_json(200, ['success' => true, 'workshops' => $fetchAll()]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = rr_admin_read_json_body();
    $action = (string)($input['action'] ?? 'status');

    if ($action === 'seed' && is_array($input['workshops'] ?? null)) {
        $stmt = $db->prepare('INSERT INTO workshops (id, workshop_name, mechanic_name, cnic, phone, city, status) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE workshop_name = VALUES(workshop_name), mechanic_name = VALUES(mechanic_name), status = VALUES(status)');
        foreach ($input['workshops'] as $w) {
            $id = (string)($w['id'] ?? $w['cnic'] ?? '');
            if ($id === '') continue;
            $wName = (string)($w['workshop_name'] ?? $w['name'] ?? 'Workshop');
            $mName = (string)($w['mechanic_name'] ?? $w['mechanic'] ?? '');
            $cnic = (string)($w['cnic'] ?? '');
            $phone = (string)($w['phone'] ?? '');
            $city = (string)($w['city'] ?? '');
            $status = strtolower((string)($w['status'] ?? 'pending'));
            $stmt->bind_param('sssssss', $id, $wName, $mName, $cnic, $phone, $city, $status);
            $stmt->execute();
        }
        $stmt->close();
        rr_admin_json(200, ['success' => true, 'workshops' => $fetchAll()]);
    }

    $ids = $input['ids'] ?? [];
    if (!is_array($ids) || count($ids) === 0) {
        rr_admin_json(400, ['success' => false, 'message' => 'Workshop ids are required']);
    }

    $status = strtolower(trim((string)($input['status'] ?? 'pending')));
    if (!in_array($status, ['pending', 'verified', 'approved', 'rejected', 'suspended'], true)) {
        rr_admin_json(400, ['success' => false, 'message' => 'Invalid workshop status']);
    }

    $stmt = $db->prepare('UPDATE workshops SET status = ? WHERE id = ? OR cnic = ?');
    $mechVerified = in_array($status, ['verified', 'approved'], true) ? 1 : 0;
    $mStmt = $db->prepare('UPDATE mechanics SET verified = ? WHERE workshop_id = ? OR cnic = ?');
    foreach ($ids as $id) {
        $key = (string)$id;
        if ($key === '') continue;
        $stmt->bind_param('sss', $status, $key, $key);
        $stmt->execute();
        $mStmt->bind_param('iss', $mechVerified, $key, $key);
        $mStmt->execute();
    }
    $stmt->close();
    $mStmt->close();

    rr_admin_json(200, ['success' => true, 'workshops' => $fetchAll()]);
}

rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);