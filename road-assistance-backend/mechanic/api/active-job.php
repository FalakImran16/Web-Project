<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

$workshopId = (int)$_SESSION["workshop_id"];

// POST: Pending request ko accept karke 'active' status mein lana
if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $input = json_decode(file_get_contents("php://input"), true) ?: $_POST;
    $requestId = isset($input["request_id"]) ? (int)$input["request_id"] : (int)($input["id"] ?? 0);

    if ($requestId <= 0) {
        http_response_code(400);
        echo json_encode(["ok" => false, "error" => "Valid request_id zaroori hai"]);
        exit;
    }

    $stmt = $conn->prepare("
        UPDATE assistance_requests
        SET status = 'active'
        WHERE id = ? AND workshop_id = ?
    ");
    $stmt->bind_param("ii", $requestId, $workshopId);

    if (!$stmt->execute()) {
        http_response_code(500);
        echo json_encode(["ok" => false, "error" => "Request active status mein update nahi ho saki"]);
        exit;
    }

    echo json_encode([
        "ok" => true,
        "message" => "Request active jobs mein move ho gayi",
        "request_id" => $requestId
    ]);
    exit;
}

// GET: Is workshop ki 'active' requests fetch karna
$stmt = $conn->prepare("
    SELECT r.id, r.issue, r.vehicle_type, r.location_text, r.recording_enabled,
           r.approx_lat, r.approx_lng, r.created_at, u.full_name, u.last_address
    FROM assistance_requests r
    JOIN users u ON u.id = r.user_id
    WHERE r.status = 'active' AND r.workshop_id = ?
    ORDER BY r.created_at ASC
");
$stmt->bind_param("i", $workshopId);
$stmt->execute();
$rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

foreach ($rows as &$row) {
    $loc = trim((string)($row["location_text"] ?? ""));
    if ($loc === "") {
        $loc = trim((string)($row["last_address"] ?? ""));
    }
    $row["location_text"] = $loc;

    $parts = explode(" ", trim((string)($row["full_name"] ?? "User")));
    $row["user_first_name"] = $parts[0];
    unset($row["full_name"], $row["last_address"]);
}
unset($row);

echo json_encode(["ok" => true, "requests" => $rows]);