<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

$workshopId = (int)$_SESSION["workshop_id"];

// Summary count of completed ('done') jobs for this workshop
$countStmt = $conn->prepare("
    SELECT COUNT(*) AS completed_jobs
    FROM assistance_requests
    WHERE status = 'done' AND workshop_id = ?
");
$countStmt->bind_param("i", $workshopId);
$countStmt->execute();
$summaryRow = $countStmt->get_result()->fetch_assoc();

// Completed jobs list for earnings history
$stmt = $conn->prepare("
    SELECT r.id, r.issue, r.vehicle_type, r.created_at, u.full_name
    FROM assistance_requests r
    JOIN users u ON u.id = r.user_id
    WHERE r.status = 'done' AND r.workshop_id = ?
    ORDER BY r.created_at DESC
");
$stmt->bind_param("i", $workshopId);
$stmt->execute();
$rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

foreach ($rows as &$row) {
    $parts = explode(" ", trim($row["full_name"]));
    $row["user_first_name"] = $parts[0];
    unset($row["full_name"]);
}
unset($row);

echo json_encode([
    "ok" => true,
    "summary" => [
        "completed_jobs" => (int)($summaryRow["completed_jobs"] ?? 0)
    ],
    "requests" => $rows
]);