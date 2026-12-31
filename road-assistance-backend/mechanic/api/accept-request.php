<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed."]);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
$requestId = filter_var($input["request_id"] ?? null, FILTER_VALIDATE_INT);

if ($requestId === false || $requestId <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid request_id is required."]);
    exit;
}

$workshopId = (int)$_SESSION["workshop_id"];
$mechanicId = (int)$_SESSION["mechanic_id"];

$stmt = $conn->prepare("
    UPDATE assistance_requests
    SET status = 'active', mechanic_id = ?
    WHERE id = ? AND workshop_id = ? AND status = 'pending'
");
$stmt->bind_param("iii", $mechanicId, $requestId, $workshopId);
$stmt->execute();

if ($stmt->affected_rows === 0) {
    http_response_code(404);
    echo json_encode(["ok" => false, "error" => "Request not found or already accepted."]);
    exit;
}

echo json_encode(["ok" => true, "request_id" => $requestId]);