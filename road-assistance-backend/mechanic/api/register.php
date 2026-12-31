<?php
header("Content-Type: application/json");
require_once "../config/db.php";

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed"]);
    exit;
}

$data = json_decode(file_get_contents("php://input"), true);
if (!is_array($data)) {
    $data = $_POST;
}

$workshopName = trim((string)($data["workshop_name"] ?? ""));
$mechanicName = trim((string)($data["mechanic_name"] ?? ""));
$cnic         = preg_replace("/\D/", "", (string)($data["cnic"] ?? ""));
$password     = (string)($data["password"] ?? "");
$phone        = trim((string)($data["phone"] ?? ""));
$city         = trim((string)($data["address"] ?? $data["city"] ?? ""));

if ($workshopName === "" || $mechanicName === "" || strlen($cnic) !== 13 || strlen($password) < 8) {
    http_response_code(400);
    echo json_encode([
        "ok" => false,
        "error" => "Workshop name, mechanic name, valid 13-digit CNIC, and password (8+ characters) are required."
    ]);
    exit;
}

$checkStmt = $conn->prepare("SELECT id FROM mechanics WHERE cnic = ? LIMIT 1");
$checkStmt->bind_param("s", $cnic);
$checkStmt->execute();
if ($checkStmt->get_result()->fetch_assoc()) {
    $checkStmt->close();
    http_response_code(409);
    echo json_encode(["ok" => false, "error" => "An account with this CNIC already exists."]);
    exit;
}
$checkStmt->close();

$passwordHash = password_hash($password, PASSWORD_BCRYPT);

$conn->begin_transaction();
try {
    // Keep workshop IDs numeric-string so existing integer-bound mechanic queries match cleanly.
    $nextId = 1;
    $maxRes = $conn->query("SELECT COALESCE(MAX(CAST(id AS UNSIGNED)), 0) + 1 AS next_id FROM workshops");
    if ($maxRes && ($row = $maxRes->fetch_assoc())) {
        $nextId = max(1, (int)$row["next_id"]);
    }
    $workshopId = (string)$nextId;

    $wStmt = $conn->prepare(
        "INSERT INTO workshops (id, workshop_name, mechanic_name, cnic, phone, city, status)
         VALUES (?, ?, ?, ?, ?, ?, 'pending')"
    );
    $wStmt->bind_param("ssssss", $workshopId, $workshopName, $mechanicName, $cnic, $phone, $city);
    if (!$wStmt->execute()) {
        throw new Exception("Failed to create workshop record");
    }
    $wStmt->close();

    $mStmt = $conn->prepare(
        "INSERT INTO mechanics (cnic, full_name, phone, workshop_id, password_hash, verified)
         VALUES (?, ?, ?, ?, ?, 0)"
    );
    $mStmt->bind_param("sssss", $cnic, $mechanicName, $phone, $workshopId, $passwordHash);
    if (!$mStmt->execute()) {
        throw new Exception("Failed to create mechanic account");
    }
    $mechanicId = (int)$mStmt->insert_id;
    $mStmt->close();

    $conn->commit();

    http_response_code(201);
    echo json_encode([
        "ok" => true,
        "message" => "Registration submitted! Please wait for admin verification.",
        "mechanic" => [
            "id" => $mechanicId,
            "name" => $mechanicName,
            "workshopId" => $workshopId,
            "workshopName" => $workshopName,
            "verified" => false
        ]
    ]);
} catch (Throwable $e) {
    $conn->rollback();
    error_log("Mechanic register error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "Registration failed. Please try again."]);
}
