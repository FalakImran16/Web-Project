<?php
header("Content-Type: application/json");
require_once "../config/db.php";

$userId           = intval($_POST["userId"] ?? 0);
$workshopId       = intval($_POST["workshopId"] ?? $_POST["workshop_id"] ?? 1);
if ($workshopId <= 0) {
    $workshopId = 1; // Demo fallback: verified workshop ID
}

$issue            = trim($_POST["issue"] ?? "");
$vehicleType      = trim($_POST["vehicleType"] ?? "Not specified");
$locationText     = trim($_POST["locationText"] ?? "");
$recordingEnabled = intval($_POST["recordingEnabled"] ?? 1);

if ($userId <= 0 || $issue === "") {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "userId and issue required"]);
    exit;
}

$photoPath = null;
if (!empty($_FILES["photo"]["name"])) {
    $uploadDir = __DIR__ . "/../uploads/";
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }
    $ext = pathinfo($_FILES["photo"]["name"], PATHINFO_EXTENSION);
    $fileName = "req_" . time() . "_" . rand(100, 999) . "." . $ext;
    if (move_uploaded_file($_FILES["photo"]["tmp_name"], $uploadDir . $fileName)) {
        $photoPath = "uploads/" . $fileName;
    }
}

$stmt = $conn->prepare("
    INSERT INTO assistance_requests (user_id, workshop_id, issue, vehicle_type, location_text, photo_path, recording_enabled, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
");
$stmt->bind_param("iissssi", $userId, $workshopId, $issue, $vehicleType, $locationText, $photoPath, $recordingEnabled);
$stmt->execute();

echo json_encode([
    "ok" => true,
    "requestId" => $conn->insert_id,
    "workshopId" => $workshopId,
    "photoPath" => $photoPath
]);