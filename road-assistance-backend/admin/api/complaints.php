<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
$admin = rr_admin_require_auth();
$db = rr_admin_db();

$fetchAll = static function () use ($db): array {
    $res = $db->query('SELECT id, title, description, status, workshop_id, user_id, created_at, updated_at FROM complaints ORDER BY updated_at DESC');
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
};

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    rr_admin_json(200, ['success' => true, 'complaints' => $fetchAll()]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = rr_admin_read_json_body();
    $action = (string)($input['action'] ?? 'update');

    if ($action === 'seed' && is_array($input['complaints'] ?? null)) {
        $stmt = $db->prepare('INSERT INTO complaints (id, title, description, status, workshop_id, user_id) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), status = VALUES(status)');
        foreach ($input['complaints'] as $c) {
            $id = (string)($c['id'] ?? '');
            if ($id === '') continue;
            $title = (string)($c['title'] ?? 'Complaint');
            $desc = (string)($c['description'] ?? '');
            $status = (string)($c['status'] ?? 'open');
            $wid = isset($c['workshop_id']) ? (string)$c['workshop_id'] : null;
            $uid = isset($c['user_id']) ? (int)$c['user_id'] : null;
            $stmt->bind_param('sssssi', $id, $title, $desc, $status, $wid, $uid);
            $stmt->execute();
        }
        $stmt->close();
        rr_admin_json(200, ['success' => true, 'complaints' => $fetchAll()]);
    }

    $id = trim((string)($input['id'] ?? ''));
    if ($id === '') {
        rr_admin_json(400, ['success' => false, 'message' => 'Complaint id is required']);
    }

    $check = $db->prepare('SELECT id, status FROM complaints WHERE id = ? LIMIT 1');
    $check->bind_param('s', $id);
    $check->execute();
    $existing = $check->get_result()->fetch_assoc();
    $check->close();

    if (!$existing) {
        if (is_array($input['record'] ?? null)) {
            $rec = $input['record'];
            $title = (string)($rec['title'] ?? 'Complaint');
            $desc = (string)($rec['description'] ?? '');
            $status = (string)($rec['status'] ?? 'open');
            $stmt = $db->prepare('INSERT INTO complaints (id, title, description, status) VALUES (?, ?, ?, ?)');
            $stmt->bind_param('ssss', $id, $title, $desc, $status);
            $stmt->execute();
            $stmt->close();
            rr_admin_json(200, ['success' => true, 'complaints' => $fetchAll()]);
        }
        rr_admin_json(404, ['success' => false, 'message' => 'Complaint not found']);
    }

    $status = isset($input['status']) ? (string)$input['status'] : (string)$existing['status'];
    $stmt = $db->prepare('UPDATE complaints SET status = ? WHERE id = ?');
    $stmt->bind_param('ss', $status, $id);
    $stmt->execute();
    $stmt->close();

    rr_admin_json(200, ['success' => true, 'complaints' => $fetchAll()]);
}

rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);