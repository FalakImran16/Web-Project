<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

$workshopId = (int)$_SESSION["workshop_id"];

$stmt = $conn->prepare("
    SELECT r.id, r.issue, r.vehicle_type, r.created_at,
           u.full_name AS customer_name,
           p.amount, p.payment_method, p.paid_at
    FROM assistance_requests r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN payments p ON p.request_id = r.id
    WHERE r.workshop_id = ? AND r.status = 'completed'
    ORDER BY r.id DESC
");
$stmt->bind_param("i", $workshopId);
$stmt->execute();
$rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

$totalEarnings = 0.0;
$cashTotal = 0.0;
$onlineTotal = 0.0;

foreach ($rows as &$row) {
    $amt = (float)($row["amount"] ?? 0);
    $totalEarnings += $amt;
    if (($row["payment_method"] ?? "") === "CASH") {
        $cashTotal += $amt;
    } elseif (($row["payment_method"] ?? "") === "ONLINE") {
        $onlineTotal += $amt;
    }
    $row["amount"] = $amt;
}
unset($row);

echo json_encode([
    "ok" => true,
    "summary" => [
        "total_earnings" => $totalEarnings,
        "completed_jobs" => count($rows),
        "cash_total" => $cashTotal,
        "online_total" => $onlineTotal
    ],
    "jobs" => $rows
]);