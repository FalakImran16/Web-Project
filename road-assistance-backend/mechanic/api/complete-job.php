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
$amount = filter_var($input["amount"] ?? null, FILTER_VALIDATE_FLOAT);
$paymentMethod = strtoupper(trim($input["payment_method"] ?? ""));
$resolved = !empty($input["resolved"]);

if ($requestId === false || $requestId <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid request_id is required."]);
    exit;
}
if ($amount === false || $amount <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Enter a positive final service amount."]);
    exit;
}
if (!in_array($paymentMethod, ["CASH", "ONLINE"], true)) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Payment method must be CASH or ONLINE."]);
    exit;
}
if (!$resolved) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Confirm that the issue was successfully resolved."]);
    exit;
}

$workshopId = (int)$_SESSION["workshop_id"];

$conn->begin_transaction();

try {
    // 1. Request ko 'completed' mark karein (sirf agar woh 'active' ho aur isi workshop ki ho)
    $stmt = $conn->prepare("
        UPDATE assistance_requests
        SET status = 'completed'
        WHERE id = ? AND workshop_id = ? AND status = 'active'
    ");
    $stmt->bind_param("ii", $requestId, $workshopId);
    $stmt->execute();

    if ($stmt->affected_rows === 0) {
        $conn->rollback();
        http_response_code(404);
        echo json_encode(["ok" => false, "error" => "Active job not found or already completed."]);
        exit;
    }

    // 2. Payment record alag 'payments' table mein save karein (3NF)
    $payStmt = $conn->prepare("
        INSERT INTO payments (request_id, amount, payment_method)
        VALUES (?, ?, ?)
    ");
    $payStmt->bind_param("ids", $requestId, $amount, $paymentMethod);
    $payStmt->execute();

    $conn->commit();

    echo json_encode([
        "ok" => true,
        "request_id" => $requestId,
        "amount" => $amount,
        "payment_method" => $paymentMethod
    ]);
} catch (Exception $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "Database error while completing job."]);
}