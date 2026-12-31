<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
$admin = rr_admin_require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);
}

$db = rr_admin_db();

$totalComplaints = (int)$db->query('SELECT COUNT(*) AS c FROM complaints')->fetch_assoc()['c'];
$openComplaints = (int)$db->query("SELECT COUNT(*) AS c FROM complaints WHERE LOWER(status) NOT IN ('resolved', 'closed')")->fetch_assoc()['c'];
$totalWorkshops = (int)$db->query('SELECT COUNT(*) AS c FROM workshops')->fetch_assoc()['c'];
$pendingWorkshops = (int)$db->query("SELECT COUNT(*) AS c FROM workshops WHERE LOWER(status) = 'pending'")->fetch_assoc()['c'];
$verifiedWorkshops = (int)$db->query("SELECT COUNT(*) AS c FROM workshops WHERE LOWER(status) IN ('verified', 'approved')")->fetch_assoc()['c'];
$totalRecordings = (int)$db->query('SELECT COUNT(*) AS c FROM recordings')->fetch_assoc()['c'];

$totalRequests = 0;
$activeRequests = 0;
$completedRequests = 0;

$reqRes = $db->query("
    SELECT
        COUNT(*) AS total_c,
        SUM(CASE WHEN LOWER(status) IN ('pending', 'accepted', 'in_progress', 'active') THEN 1 ELSE 0 END) AS active_c,
        SUM(CASE WHEN LOWER(status) IN ('completed', 'done') THEN 1 ELSE 0 END) AS completed_c
    FROM assistance_requests
");
if ($reqRes && ($row = $reqRes->fetch_assoc())) {
    $totalRequests = (int)($row['total_c'] ?? 0);
    $activeRequests = (int)($row['active_c'] ?? 0);
    $completedRequests = (int)($row['completed_c'] ?? 0);
}

rr_admin_json(200, [
    'success' => true,
    'admin' => [
        'email' => $admin['email'],
        'name' => $admin['name'] ?? 'Admin',
        'expiresAt' => $admin['expiresAt'] ?? 0,
    ],
    'stats' => [
        'totalComplaints' => $totalComplaints,
        'openComplaints' => $openComplaints,
        'totalWorkshops' => $totalWorkshops,
        'pendingWorkshops' => $pendingWorkshops,
        'verifiedWorkshops' => $verifiedWorkshops,
        'totalRecordings' => $totalRecordings,
        'totalRequests' => $totalRequests,
        'activeRequests' => $activeRequests,
        'completedRequests' => $completedRequests,
    ],
]);