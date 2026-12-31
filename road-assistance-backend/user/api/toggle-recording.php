<?php
require_once "../config/db.php";

$data             = json_decode(file_get_contents("php://input"), true);
$requestId        = intval($data["requestId"] ?? 0);
$recordingEnabled = isset($data["recordingEnabled"]) ? intval((bool)$data["recordingEnabled"]) : 1;

if ($requestId <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid requestId required"]);
    exit;
}

$stmt = $conn->prepare("UPDATE assistance_requests SET recording_enabled = ? WHERE id = ?");
$stmt->bind_param("ii", $recordingEnabled, $requestId);
$stmt->execute();

echo json_encode([
    "ok" => true,
    "requestId" => $requestId,
    "recording_enabled" => $recordingEnabled,
    "mechanic_notice" => "This session may be recorded"
]);