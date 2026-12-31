<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/auth.php';
require_once dirname(__DIR__) . '/config/db.php';
$admin = rr_admin_require_auth();
$db = rr_admin_db();

$defaultRules = [
    'active' => ['minRating' => 4.5, 'maxComplaints' => 1],
    'warning' => ['minRating' => 3.5, 'maxComplaints' => 3],
    'suspended' => ['maxComplaints' => 4],
    'updatedAt' => null,
    'updatedBy' => null,
];

$stmt = $db->prepare('SELECT rules_json FROM badge_rules WHERE id = 1 LIMIT 1');
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();

$rules = $defaultRules;
if ($row && !empty($row['rules_json'])) {
    $decoded = json_decode((string)$row['rules_json'], true);
    if (is_array($decoded)) {
        $rules = array_replace_recursive($defaultRules, $decoded);
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    rr_admin_json(200, ['success' => true, 'rules' => $rules]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = rr_admin_read_json_body();
    $active = is_array($input['active'] ?? null) ? $input['active'] : $rules['active'];
    $warning = is_array($input['warning'] ?? null) ? $input['warning'] : $rules['warning'];
    $suspended = is_array($input['suspended'] ?? null) ? $input['suspended'] : $rules['suspended'];

    $rules = [
        'active' => [
            'minRating' => (float)($active['minRating'] ?? 4.5),
            'maxComplaints' => (int)($active['maxComplaints'] ?? 1),
        ],
        'warning' => [
            'minRating' => (float)($warning['minRating'] ?? 3.5),
            'maxComplaints' => (int)($warning['maxComplaints'] ?? 3),
        ],
        'suspended' => [
            'maxComplaints' => (int)($suspended['maxComplaints'] ?? 4),
        ],
        'updatedAt' => gmdate('c'),
        'updatedBy' => $admin['email'],
    ];

    $jsonRules = json_encode($rules, JSON_UNESCAPED_UNICODE);
    $save = $db->prepare('INSERT INTO badge_rules (id, rules_json) VALUES (1, ?) ON DUPLICATE KEY UPDATE rules_json = VALUES(rules_json)');
    $save->bind_param('s', $jsonRules);
    $save->execute();
    $save->close();

    $res = $db->query('SELECT id, workshop_name, mechanic_name, status, rating, disputes FROM workshops');
    $workshops = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
    foreach ($workshops as &$w) {
        $rating = (float)($w['rating'] ?? 5.0);
        $disputes = (int)($w['disputes'] ?? 0);
        if ($disputes >= $rules['suspended']['maxComplaints']) {
            $w['computedBadge'] = 'suspended';
        } elseif ($rating >= $rules['active']['minRating'] && $disputes <= $rules['active']['maxComplaints']) {
            $w['computedBadge'] = 'active';
        } elseif ($rating >= $rules['warning']['minRating'] && $disputes <= $rules['warning']['maxComplaints']) {
            $w['computedBadge'] = 'warning';
        } else {
            $w['computedBadge'] = 'review';
        }
    }
    unset($w);

    rr_admin_json(200, ['success' => true, 'rules' => $rules, 'workshops' => $workshops]);
}

rr_admin_json(405, ['success' => false, 'message' => 'Method not allowed']);