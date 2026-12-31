<?php
header("Content-Type: application/json");
require_once "../config/db.php";

$raw  = file_get_contents("php://input");
$data = json_decode($raw, true);

if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Invalid JSON payload"]);
    exit;
}

$requestId    = intval($data["requestId"] ?? $data["request_id"] ?? 0);
$userId       = intval($data["userId"] ?? $data["user_id"] ?? 0);
$rawWorkshop  = trim((string)($data["workshopName"] ?? $data["workshop_name"] ?? ""));
$rating       = intval($data["rating"] ?? 0);
$comment      = trim((string)($data["comment"] ?? $data["feedback"] ?? ""));

if ($requestId <= 0 || $userId <= 0 || $rating < 1 || $rating > 5) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "requestId, userId, and rating (1-5) required"]);
    exit;
}

$conn->begin_transaction();

try {
    // Verify request belongs to user (and check if workshop_name column exists if needed)
    $check = $conn->prepare("SELECT id FROM assistance_requests WHERE id = ? AND user_id = ? LIMIT 1");
    if (!$check) {
        throw new Exception("Prepare check failed: " . $conn->error);
    }
    $check->bind_param("ii", $requestId, $userId);
    $check->execute();
    $res = $check->get_result();
    if (!$res || $res->num_rows === 0) {
        throw new Exception("Assistance request not found for this user");
    }

    // Avoid saving numeric IDs as workshop_name
    if ($rawWorkshop === "" || ctype_digit($rawWorkshop)) {
        $workshopName = "Verified Service Partner";
    } else {
        $workshopName = $rawWorkshop;
    }

    // Insert into reviews
    $stmt = $conn->prepare("
        INSERT INTO reviews (request_id, user_id, workshop_name, rating, comment)
        VALUES (?, ?, ?, ?, ?)
    ");
    if (!$stmt) {
        throw new Exception("Prepare insert failed: " . $conn->error);
    }
    $stmt->bind_param("iisis", $requestId, $userId, $workshopName, $rating, $comment);
    if (!$stmt->execute()) {
        throw new Exception("Insert failed: " . $stmt->error);
    }
    $reviewId = $conn->insert_id;

    // Mark request completed
    $upd = $conn->prepare("UPDATE assistance_requests SET status = 'completed' WHERE id = ? AND user_id = ?");
    if (!$upd) {
        throw new Exception("Prepare update failed: " . $conn->error);
    }
    $upd->bind_param("ii", $requestId, $userId);
    if (!$upd->execute()) {
        throw new Exception("Update failed: " . $upd->error);
    }

    $conn->commit();

    echo json_encode([
        "ok" => true,
        "reviewId" => $reviewId,
        "workshopName" => $workshopName,
        "message" => "Review saved"
    ]);
} catch (Throwable $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode([
        "ok" => false,
        "error" => $e->getMessage()
    ]);
}