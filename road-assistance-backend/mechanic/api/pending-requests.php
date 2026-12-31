<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

$workshopId = (int)($_SESSION["workshop_id"] ?? 0);

if ($workshopId > 0) {
    $stmt = $conn->prepare("
        SELECT r.id, r.issue, r.vehicle_type, r.recording_enabled,
               r.approx_lat, r.approx_lng, r.location_text, r.created_at, u.full_name
        FROM assistance_requests r
        JOIN users u ON u.id = r.user_id
        WHERE r.status = 'pending'
          AND (r.workshop_id = ? OR r.workshop_id IS NULL OR r.workshop_id = 0)
        ORDER BY r.created_at ASC
    ");
    $stmt->bind_param("i", $workshopId);
} else {
    $stmt = $conn->prepare("
        SELECT r.id, r.issue, r.vehicle_type, r.recording_enabled,
               r.approx_lat, r.approx_lng, r.location_text, r.created_at, u.full_name
        FROM assistance_requests r
        JOIN users u ON u.id = r.user_id
        WHERE r.status = 'pending'
        ORDER BY r.created_at ASC
    ");
}

$stmt->execute();
$rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

// Privacy: user ka sirf pehla naam bhejo
foreach ($rows as &$row) {
    $parts = explode(" ", trim($row["full_name"] ?? ""));
    $row["user_first_name"] = $parts[0] ?: "User";
    unset($row["full_name"]);
}
unset($row);

echo json_encode(["ok" => true, "requests" => $rows]);