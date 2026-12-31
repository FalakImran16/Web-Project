<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
rr_admin_start_session();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);
}

$input = rr_admin_read_json_body();
$email = strtolower(trim((string)($input['email'] ?? '')));
$password = (string)($input['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
    rr_admin_json(401, ['success' => false, 'authenticated' => false, 'message' => 'Invalid email or password.']);
}

$db = rr_admin_db();
$stmt = $db->prepare('SELECT email, password_hash, name, role FROM admin_users WHERE email = ? LIMIT 1');
$stmt->bind_param('s', $email);
$stmt->execute();
$adminRow = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$adminRow || !password_verify($password, (string)$adminRow['password_hash'])) {
    rr_admin_json(401, ['success' => false, 'authenticated' => false, 'message' => 'Invalid email or password.']);
}

session_regenerate_id(true);
$expiresAt = (time() + 8 * 3600) * 1000;
$session = [
    'authenticated' => true,
    'role' => (string)($adminRow['role'] ?: 'admin'),
    'email' => (string)$adminRow['email'],
    'name' => (string)($adminRow['name'] ?: 'Admin'),
    'expiresAt' => $expiresAt,
];
$_SESSION['rr_admin'] = $session;

rr_admin_json(200, ['success' => true] + $session);