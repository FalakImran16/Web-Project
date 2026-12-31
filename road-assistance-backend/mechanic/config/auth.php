<?php
session_start();

function requireMechanic() {
    if (empty($_SESSION["mechanic_id"]) || ($_SESSION["role"] ?? "") !== "mechanic") {
        header("Content-Type: application/json");
        http_response_code(401);
        echo json_encode(["ok" => false, "error" => "Pehle login karein"]);
        exit;
    }
}