<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
$admin = rr_admin_require_auth();
$db = rr_admin_db();

$fetchRecordings = static function () use ($db): array {
    $res = $db->query('SELECT id, request_id, file_path, duration_sec, notes, created_at FROM recordings ORDER BY created_at DESC');
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
};

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    rr_admin_json(200, ['success' => true, 'recordings' => $fetchRecordings(), 'accessLogs' => []]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = rr_admin_read_json_body();
    $action = (string)($input['action'] ?? 'log_access');

    if ($action === 'seed' && is_array($input['recordings'] ?? null)) {
        $stmt = $db->prepare('INSERT INTO recordings (id, request_id, file_path, duration_sec, notes) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE file_path = VALUES(file_path), notes = VALUES(notes)');
        foreach ($input['recordings'] as $r) {
            $id = (string)($r['id'] ?? uniqid('rec_', true));
            $reqId = isset($r['requestId']) ? (string)$r['requestId'] : null;
            $path = (string)($r['file_path'] ?? $r['url'] ?? '');
            $dur = (int)($r['duration_sec'] ?? 0);
            $notes = (string)($r['notes'] ?? '');
            $stmt->bind_param('sssis', $id, $reqId, $path, $dur, $notes);
            $stmt->execute();
        }
        $stmt->close();
        rr_admin_json(200, ['success' => true, 'recordings' => $fetchRecordings(), 'accessLogs' => []]);
    }

    $requestId = trim((string)($input['requestId'] ?? ''));
    $sessionId = trim((string)($input['sessionId'] ?? ''));
    if ($requestId === '' && $sessionId === '') {
        rr_admin_json(400, ['success' => false, 'message' => 'requestId or sessionId required']);
    }

    $entry = [
        'requestId' => $requestId,
        'sessionId' => $sessionId,
        'adminEmail' => $admin['email'],
        'playedAt' => gmdate('c'),
    ];
    rr_admin_json(200, ['success' => true, 'entry' => $entry, 'accessLogs' => [$entry]]);
}

rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);